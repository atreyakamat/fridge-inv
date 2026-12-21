from app.db.session import SessionLocal
from app.services.seed import seed_demo_data


def main() -> None:
    db = SessionLocal()
    try:
        summary = seed_demo_data(db)
        print(f"Demo seed summary: {summary}")
    finally:
        db.close()


if __name__ == "__main__":
    main()
