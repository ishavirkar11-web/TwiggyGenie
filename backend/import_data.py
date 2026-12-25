
import pandas as pd
from models import SessionLocal, Restaurant, Dish

# Open database session
db = SessionLocal()

# Read CSV files
restaurants_df = pd.read_csv(
    r"..\dataset\twiggy_genie_v1\restaurants.csv"
)

dishes_df = pd.read_csv(
    r"..\dataset\twiggy_genie_v1\dishes.csv"
)

# Convert NaN values to None
restaurants_df = restaurants_df.where(
    pd.notnull(restaurants_df), None
)

dishes_df = dishes_df.where(
    pd.notnull(dishes_df), None
)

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

# Save changes
db.commit()

print("Restaurants imported:", db.query(Restaurant).count())
print("Dishes imported:", db.query(Dish).count())

db.close()
