from app.db.session import SessionLocal
from app.services.seed import bootstrap_admin


def main() -> None:
    db = SessionLocal()
    try:
        admin = bootstrap_admin(db)
        print(f"Administrator ready: {admin.username} ({admin.email})")
    finally:
        db.close()


if __name__ == "__main__":
    main()
