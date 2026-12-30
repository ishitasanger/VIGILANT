
import sqlite3

connection = sqlite3.connect("doomsday_sentinel.db")
cursor = connection.cursor()

try:
    cursor.execute(
        "ALTER TABLE evidence ADD COLUMN sha256_hash VARCHAR(64)"
    )
    connection.commit()
    print("SHA-256 column added successfully!")

except sqlite3.OperationalError as error:
    print("Database message:", error)

finally:
    connection.close()
