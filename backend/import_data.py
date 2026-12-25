from pathlib import Path
import pandas as pd
from models import SessionLocal, Restaurant, Dish

# Locate dataset using a cross-platform path
BASE_DIR = Path(__file__).resolve().parent
DATA_DIR = BASE_DIR.parent / "dataset" / "twiggy_genie_v1"

restaurants_df = pd.read_csv(DATA_DIR / "restaurants.csv")
dishes_df = pd.read_csv(DATA_DIR / "dishes.csv")

db = SessionLocal()

try:
    # Import restaurants
    for _, row in restaurants_df.iterrows():
        restaurant = Restaurant(
            id=row["id"],
            name=row["name"],
            city=row["city"],
            cuisine=row["cuisine"],
            description=row["description"],
            lat=row["lat"],
            lng=row["lng"],
            rating=row["rating"],
            open_hours=row["open_hours"],
            is_open=row["is_open"],
            price_band=row["price_band"]
        )
        db.merge(restaurant)

    # Import dishes
    for _, row in dishes_df.iterrows():
        dish = Dish(
            id=row["id"],
            restaurant_id=row["restaurant_id"],
            name=row["name"],
            veg_type=row["veg_type"],
            jain_friendly=row["jain_friendly"],
            spice_level=row["spice_level"],
            allergens=None if pd.isna(row["allergens"]) else row["allergens"],
            price=row["price"],
            prep_minutes=row["prep_minutes"],
            rating=row["rating"]
        )
        db.merge(dish)

    db.commit()

    print("Restaurants imported:", db.query(Restaurant).count())
    print("Dishes imported:", db.query(Dish).count())

except Exception:
    db.rollback()
    raise

finally:
    db.close()
