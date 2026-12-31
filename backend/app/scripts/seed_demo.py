from app.core.config import get_settings
from app.db.session import SessionLocal
from app.services.seed import seed_demo_data


def main() -> None:
    if get_settings().is_production:
        # Demo accounts have passwords published in the README.
        raise SystemExit("Demo data cannot be seeded when ENVIRONMENT=production.")
    db = SessionLocal()
    try:
        summary = seed_demo_data(db)
        print(f"Demo seed summary: {summary}")
    finally:
        db.close()


if __name__ == "__main__":
    main()
