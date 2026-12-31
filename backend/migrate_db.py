import sqlite3
from datetime import datetime

DB_NAME = "paperlink.db"

connection = sqlite3.connect(DB_NAME)
cursor = connection.cursor()

try:
        # Add material status column
    material_columns = [
        row[1] for row in cursor.execute(
            "PRAGMA table_info(materials)"
        ).fetchall()
    ]

    if "status" not in material_columns:
        cursor.execute(
            """
            ALTER TABLE materials
            ADD COLUMN status VARCHAR(20) NOT NULL DEFAULT 'pending'
            """
        )

    if "error_message" not in material_columns:
        cursor.execute(
            """
            ALTER TABLE materials
            ADD COLUMN error_message VARCHAR(1000)
            """
        )
        # Add role column to workspace members
    member_columns = [
        row[1] for row in cursor.execute(
            "PRAGMA table_info(workspace_members)"
        ).fetchall()
    ]

    if "role" not in member_columns:
        cursor.execute(
            """
            ALTER TABLE workspace_members
            ADD COLUMN role VARCHAR(20) NOT NULL DEFAULT 'member'
            """
        )

    # Assign admin role to workspace creators
    cursor.execute(
        """
        UPDATE workspace_members
        SET role = 'admin'
        WHERE user_id IN (
            SELECT created_by
            FROM workspaces
            WHERE workspaces.id = workspace_members.workspace_id
        )
        """
    )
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

    if "reply_to_message_id" not in message_columns:
        cursor.execute(
            """
            ALTER TABLE messages
            ADD COLUMN reply_to_message_id INTEGER
            REFERENCES messages(id)
            """
        )    

    # Add pinned-message columns
    message_columns = [
        row[1] for row in cursor.execute(
            "PRAGMA table_info(messages)"
        ).fetchall()
    ]

    if "is_pinned" not in message_columns:
        cursor.execute(
            """
            ALTER TABLE messages
            ADD COLUMN is_pinned INTEGER NOT NULL DEFAULT 0
            """
        )

    if "pinned_at" not in message_columns:
        cursor.execute(
            """
            ALTER TABLE messages
            ADD COLUMN pinned_at DATETIME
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
    # Create message reactions table
    cursor.execute(
        """
        CREATE TABLE IF NOT EXISTS message_reactions (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            message_id INTEGER NOT NULL,
            user_id INTEGER NOT NULL,
            reaction VARCHAR(20) NOT NULL,

            FOREIGN KEY (message_id)
                REFERENCES messages(id),

            FOREIGN KEY (user_id)
                REFERENCES users(id),

            CONSTRAINT unique_message_user_reaction
                UNIQUE (message_id, user_id, reaction)
        )
        """
    )
    connection.commit()
    print("Database migration completed successfully!")

except Exception as error:
    connection.rollback()
    print("Migration failed:", error)

finally:
    connection.close()
