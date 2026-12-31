from collections import defaultdict, deque
from datetime import datetime
from typing import Optional

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.orm import Session

from app.database import get_db
from app.models.device import Device
from app.models.event import Event

router = APIRouter(prefix="/api/network", tags=["Network Intelligence"])


def _network(db: Session):
    devices = db.query(Device).order_by(Device.id).all()
    events = db.query(Event).order_by(Event.timestamp.asc()).all()
    by_id = {d.device_id: d for d in devices}
    ip_groups = defaultdict(list)
    for d in devices:
        ip_groups[d.ip_address].append(d.device_id)

    def resolve(value: Optional[str]):
        if not value:
            return None
        if value in by_id:
            return value
        matches = ip_groups.get(value, [])
        # A shared IP belongs to the first registered device, the same rule the
        # detectors use for alerts. Nodes carry shared_ip_with so it is disclosed.
        if matches:
            return matches[0]
        return f"ip:{value}"

    nodes = {d.device_id: {
        "id": d.device_id, "device_id": d.device_id, "name": d.name,
        "ip": d.ip_address, "ip_address": d.ip_address,
        "type": d.device_type, "device_type": d.device_type,
        "criticality": d.criticality, "status": (d.status or "active").lower(),
        "purpose": d.purpose,
    } for d in devices}
    for owners in ip_groups.values():
        if len(owners) > 1:
            for device_id in owners:
                nodes[device_id]["shared_ip_with"] = [o for o in owners if o != device_id]
                nodes[device_id]["ip_owner"] = device_id == owners[0]
    edges = {}
    for event in events:
        source = resolve(event.source_ip)
        target = resolve(event.destination_ip)
        if not source or not target or source == target:
            continue
        for node_id, address in ((source, event.source_ip), (target, event.destination_ip)):
            if node_id not in nodes:
                nodes[node_id] = {
                    "id": node_id, "device_id": node_id,
                    "name": f"Unregistered endpoint {address}", "ip": address,
                    "ip_address": address, "type": "unknown", "device_type": "unknown",
                    "criticality": 0, "status": "unregistered",
                }
        key = (source, target)
        details = event.details if isinstance(event.details, dict) else {}
        success = details.get("success") is True or str(details.get("status", "")).lower() in {"success", "established", "accepted"}
        basis = "observed" if success else "inferred"
        edge = edges.setdefault(key, {
            "id": f"{source}->{target}", "source": source, "target": target,
            "basis": basis, "count": 0, "ports": set(),
            "first_seen": event.timestamp.isoformat() if event.timestamp else None,
            "last_seen": event.timestamp.isoformat() if event.timestamp else None,
        })
        edge["count"] += 1
        if event.destination_port:
            edge["ports"].add(str(event.destination_port))
        edge["last_seen"] = event.timestamp.isoformat() if event.timestamp else edge["last_seen"]
        if basis == "observed":
            edge["basis"] = "observed"

    edge_rows = []
    for edge in edges.values():
        ports = edge.pop("ports")
        edge_rows.append({**edge, "port": ", ".join(sorted(ports)) or None})
    return list(nodes.values()), edge_rows


def _adjacency(nodes, edges):
    ids = {n["id"] for n in nodes}
    graph = {node_id: [] for node_id in ids}
    for edge in edges:
        if edge["source"] in graph and edge["target"] in graph:
            graph[edge["source"]].append(edge["target"])
    return graph


def _normalize_source(nodes, graph, source):
    if source in graph:
        return source
    prefixed = f"ip:{source}"
    if prefixed in graph:
        return prefixed
    matches = [n["id"] for n in nodes if n.get("ip") == source]
    if len(matches) == 1 and matches[0] in graph:
        return matches[0]
    raise HTTPException(status_code=404, detail=f"Unknown or ambiguous source device: {source}")


def _reachable(graph, source, max_depth=12):
    if source not in graph:
        raise HTTPException(status_code=404, detail=f"Unknown source device: {source}")
    found, queue = [], deque([(source, 0)])
    visited = {source}
    while queue:
        node, depth = queue.popleft()
        if depth >= max_depth:
            continue
        for neighbor in graph.get(node, []):
            if neighbor not in visited:
                visited.add(neighbor)
                found.append(neighbor)
                queue.append((neighbor, depth + 1))
    return found


@router.get("/graph")
def network_graph(db: Session = Depends(get_db)):
    nodes, edges = _network(db)
    return {"nodes": nodes, "edges": edges, "metadata": {
        "node_count": len(nodes), "edge_count": len(edges),
        "edge_note": "Observed edges require explicit success metadata; other event-derived relationships are inferred.",
    }}


@router.get("/attack-paths")
def attack_paths(source_device_id: str = Query(...), max_depth: int = Query(5, ge=1, le=12), db: Session = Depends(get_db)):
    nodes, edges = _network(db)
    graph = _adjacency(nodes, edges)
    source_device_id = _normalize_source(nodes, graph, source_device_id)
    reachable = _reachable(graph, source_device_id, max_depth)
    critical = {n["id"] for n in nodes if (n.get("criticality") or 0) >= 70}
    targets = [target for target in reachable if target in critical]
    # Return transparent shortest paths to critical assets and a bounded reachability set.
    paths = []
    for target in targets[:20]:
        queue = deque([(source_device_id, [source_device_id])])
        seen = {source_device_id}
        while queue:
            current, path = queue.popleft()
            if current == target:
                paths.append({"id": f"path-{len(paths)+1}", "device_ids": path, "basis": "inferred", "note": "Shortest path over event-derived communication relationships; not proof of attacker movement."})
                break
            for nxt in graph.get(current, []):
                if nxt not in seen:
                    seen.add(nxt)
                    queue.append((nxt, path + [nxt]))
    return {"source_device_id": source_device_id, "paths": paths, "reachable_device_ids": reachable, "reachable_count": len(reachable), "note": "Graph reachability estimates potential exposure; it does not predict attacker actions."}


@router.get("/blast-radius")
def blast_radius(source_device_id: str = Query(...), max_depth: int = Query(12, ge=1, le=20), db: Session = Depends(get_db)):
    nodes, edges = _network(db)
    graph = _adjacency(nodes, edges)
    source_device_id = _normalize_source(nodes, graph, source_device_id)
    reachable = _reachable(graph, source_device_id, max_depth)
    by_id = {n["id"]: n for n in nodes}
    services = sorted({by_id[i].get("type", "unknown") for i in reachable if by_id.get(i)})
    critical = [i for i in reachable if (by_id.get(i, {}).get("criticality") or 0) >= 70]
    return {"source_device_id": source_device_id, "reachable_device_ids": reachable,
            "reachable_count": len(reachable), "critical_device_ids": critical,
            "critical_device_count": len(critical), "exposed_device_types": services,
            "note": "Estimated reachability from recorded communication relationships, not confirmed compromise or damage."}
