# 🛡️ VIGILANT – DOOMSDAY SENTINEL

### AI-Powered Cybersecurity Threat Detection & Response Intelligence Platform

VIGILANT is an intelligent cybersecurity platform designed to detect suspicious network and web application activity, analyse potential threats, preserve digital evidence, and support informed security response decisions.

Instead of simply generating security alerts, VIGILANT aims to connect threat detection with evidence, risk assessment and response intelligence through a unified dashboard.

---

## 🚀 Key Features

### 1. Network Intrusion Detection
- Detects suspicious network behaviour.
- Identifies port scanning activity.
- Analyses repeated connection attempts and failed logins.
- Generates security alerts based on detection results.

### 2. AI-Based Threat Detection
- Uses machine learning-based anomaly detection.
- Implements the Isolation Forest algorithm.
- Analyses network events to identify unusual behaviour.
- Generates anomaly alerts with associated scores.

### 3. OWASP-Based Web Security
- Inspects HTTP requests for suspicious patterns.
- Detects potential SQL Injection attempts.
- Identifies Cross-Site Scripting (XSS).
- Checks for path traversal and command injection patterns.

### 4. Evidence Vault
- Maintains evidence associated with security alerts.
- Stores evidence descriptions and timestamps.
- Generates SHA-256 hashes for evidence integrity tracking.
- Helps analysts understand why an alert was generated.

### 5. Response Intelligence
- Evaluates detected threats and possible responses.
- Assesses alternative response scenarios.
- Supports response approval evaluation.
- Includes counterfactual analysis and reversibility assessment.
- Provides recommendations without automatically executing security actions.

### 6. Security Investigation
The platform also includes investigation-oriented capabilities such as:

- **Attack Path:** Explore potential routes through which a threat could reach connected assets.
- **Blast Radius:** Assess the potential impact of a compromised device.
- **Incident Intelligence:** Present security information to support investigation and decision-making.

---

## 🧪 Security Testing / Lab Simulation

VIGILANT provides controlled lab scenarios to demonstrate its detection capabilities.

The dashboard includes six testing options:

| Test | Purpose |
|---|---|
| Port Scan | Demonstrates port scanning detection |
| Brute Force | Demonstrates repeated login attempt detection |
| SQL Injection | Tests SQL injection detection |
| XSS | Tests cross-site scripting detection |
| AI Anomaly | Runs machine learning-based anomaly detection |
| Normal Traffic | Provides a normal traffic baseline |

The frontend displays actual responses received from the backend, including available alert information and supporting evidence.

These lab tests are controlled demonstrations and should not be confused with continuous live network monitoring.

---

## 🏗️ Technology Stack

**Backend**
- Python
- FastAPI
- Uvicorn
- SQLAlchemy
- Pydantic

**Machine Learning & Data Processing**
- Scikit-learn
- NumPy
- Pandas

**Network Security**
- Scapy
- OWASP-based request inspection

**Frontend**
- React
- TypeScript
- Vite
- Tailwind CSS

**Security & Integrity**
- SHA-256 hashing
- Evidence tracking
- Threat assessment

---

## ⚙️ Project Setup

### Prerequisites

- Python 3.10 or later
- Node.js and npm
- Git

### 1. Clone the repository

```bash
git clone <YOUR_GITHUB_REPOSITORY_URL>
cd VIGILANT
```

### 2. Set up the backend

Navigate to the backend directory:

```bash
cd backend
```

Create a virtual environment:

```bash
python -m venv venv
```

Activate it on Windows:

```bash
venv\Scripts\activate
```

Install dependencies:

```bash
pip install -r requirements.txt
```

### 3. Start the backend server

```bash
uvicorn app.main:app --reload
```

The backend will run at:

```text
http://127.0.0.1:8000
```

Access the interactive API documentation at:

```text
http://127.0.0.1:8000/docs
```

### 4. Start the frontend

Open another terminal and navigate to the frontend directory:

```bash
cd frontend
```

Install dependencies:

```bash
npm install
```

Start the development server:

```bash
npm run dev
```

Open the local URL displayed in your terminal.

---

## 🔗 Backend API Overview

| Module | Method | Endpoint |
|---|---|---|
| Health Check | GET | `/` |
| Register Device | POST | `/api/devices` |
| List Devices | GET | `/api/devices` |
| Submit Event | POST | `/api/events` |
| Retrieve Events | GET | `/api/events` |
| Network Detection | POST | `/api/detection/run` |
| AI Anomaly Detection | POST | `/api/anomaly/run` |
| Anomaly Alerts | GET | `/api/anomaly/alerts` |
| OWASP Inspection | POST | `/api/web-security/inspect` |
| Retrieve Alerts | GET | `/api/alerts` |
| Retrieve Alert | GET | `/api/alerts/{alert_id}` |
| Retrieve Evidence | GET | `/api/alerts/{alert_id}/evidence` |
| Threat Assessment | POST | `/api/intelligence/assess` |
| Response Evaluation | POST | `/api/intelligence/evaluate-response` |
| Response Approval | POST | `/api/intelligence/approve-response` |
| Reversibility Assessment | POST | `/api/intelligence/reversibility` |
| Counterfactual Analysis | POST | `/api/intelligence/counterfactual` |
| Containment Verification | POST | `/api/intelligence/verify-containment` |

For complete request and response schemas, refer to the FastAPI Swagger documentation at `/docs`.

---

## 🔄 System Workflow

The intended security workflow follows:

**DETECT → INVESTIGATE → ASSESS → RESPOND → VERIFY**

1. **Detect:** Identify suspicious network and application activity.
2. **Investigate:** Examine generated alerts and supporting evidence.
3. **Assess:** Evaluate threat severity, confidence and possible consequences.
4. **Respond:** Compare potential security response strategies.
5. **Verify:** Evaluate reported containment outcomes.

---

## 🎯 Project Objective

The objective of VIGILANT is to move beyond conventional alert-based cybersecurity monitoring towards evidence-driven security decision-making.

By combining network security, machine learning, evidence preservation and response intelligence, the platform aims to help security analysts understand threats and evaluate proportionate responses.

### Core Philosophy

**A security alert should not just tell us that something is wrong. It should help us understand what happened, why it matters, what could be affected and how to respond.**

---

## ⚠️ Important Notes

- Run the backend before starting frontend operations that require API connectivity.
- Backend and frontend must be configured to communicate with the correct API URL.
- Lab scenarios are controlled security demonstrations.
- AI anomaly results depend on the available event dataset.
- Response recommendations do not automatically imply that a firewall rule or device isolation has been executed.
- A stored SHA-256 hash alone does not establish successful integrity verification.

---

## 👩‍💻 Project

**Project Name:** DOOMSDAY SENTINEL  
**Application Name:** VIGILANT  
**Domain:** Cybersecurity | Artificial Intelligence | Network Security | Threat Intelligence

