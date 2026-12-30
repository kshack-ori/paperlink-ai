import sqlite3
from datetime import datetime

DB_NAME = "paperlink.db"

connection = sqlite3.connect(DB_NAME)
cursor = connection.cursor()

try:
    # Check existing channel columns
    channel_columns = [
        row[1] for row in cursor.execute(
            "PRAGMA table_info(channels)"
        ).fetchall()
    ]

    if "created_at" not in channel_columns:
        cursor.execute(
            "ALTER TABLE channels ADD COLUMN created_at DATETIME"
        )

        cursor.execute(
            "UPDATE channels SET created_at = ? WHERE created_at IS NULL",
            (datetime.utcnow().isoformat(),)
        )

    # Check existing message columns
    message_columns = [
        row[1] for row in cursor.execute(
            "PRAGMA table_info(messages)"
        ).fetchall()
    ]

    if "channel_id" not in message_columns:
        cursor.execute(
            "ALTER TABLE messages ADD COLUMN channel_id INTEGER REFERENCES channels(id)"
        )

    if "category" not in message_columns:
        cursor.execute(
            """
            ALTER TABLE messages
            ADD COLUMN category VARCHAR(20) NOT NULL DEFAULT 'social'
            """
        )

    # Create General channel for every existing workspace
    workspaces = cursor.execute(
        "SELECT id FROM workspaces"
    ).fetchall()

    for (workspace_id,) in workspaces:
        general = cursor.execute(
            """
            SELECT id FROM channels
            WHERE workspace_id = ? AND LOWER(name) = 'general'
            """,
            (workspace_id,)
        ).fetchone()

        if general is None:
            cursor.execute(
                """
                INSERT INTO channels (workspace_id, name, created_at)
                VALUES (?, 'General', ?)
                """,
                (workspace_id, datetime.utcnow().isoformat())
            )

            general_id = cursor.lastrowid
        else:
            general_id = general[0]

        # Assign existing messages to General
        cursor.execute(
            """
            UPDATE messages
            SET channel_id = ?
            WHERE workspace_id = ? AND channel_id IS NULL
            """,
            (general_id, workspace_id)
        )

    connection.commit()
    print("Database migration completed successfully!")

except Exception as error:
    connection.rollback()
    print("Migration failed:", error)

finally:
    connection.close()
    