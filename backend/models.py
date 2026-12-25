
from sqlalchemy import (
    create_engine, Column, Integer, String, Float,
    ForeignKey, DateTime, Boolean
)
from sqlalchemy.orm import declarative_base, sessionmaker
from datetime import datetime

DATABASE_URL = "sqlite:///./twiggy_genie.db"

engine = create_engine(
    DATABASE_URL,
    connect_args={"check_same_thread": False}
)

SessionLocal = sessionmaker(
    autocommit=False,
    autoflush=False,
    bind=engine
)

Base = declarative_base()


# USER TABLE
class User(Base):
    __tablename__ = "users"

    id = Column(Integer, primary_key=True, index=True)
    name = Column(String, nullable=False)
    email = Column(String, unique=True, index=True, nullable=False)
    password = Column(String, nullable=False)
    address = Column(String, default="")
    diet = Column(String, default="any")
    allergens = Column(String, default="")
    budget = Column(Float, default=1000)


# RESTAURANT TABLE
class Restaurant(Base):
    __tablename__ = "restaurants"

    id = Column(String, primary_key=True, index=True)
    name = Column(String, nullable=False)
    city = Column(String)
    cuisine = Column(String)
    rating = Column(Float)
    price_band = Column(String)
    description = Column(String)
    lat = Column(Float)
    lng = Column(Float)
    open_hours = Column(String)
    is_open = Column(Boolean)


# DISH TABLE
class Dish(Base):
    __tablename__ = "dishes"

    id = Column(String, primary_key=True, index=True)
    restaurant_id = Column(
        String,
        ForeignKey("restaurants.id"),
        nullable=False
    )
    name = Column(String, nullable=False)
    price = Column(Float, nullable=False)
    veg_type = Column(String)
    jain_friendly = Column(Boolean)
    spice_level = Column(String)
    allergens = Column(String, default="")
    prep_minutes = Column(Integer)
    rating = Column(Float)

    @property
    def diet_type(self):
        value = (self.veg_type or "").strip().lower()

        if value in ["veg", "vegetarian"]:
            return "vegetarian"

        if value in ["nonveg", "non-veg", "non veg",
                     "non-vegetarian", "non vegetarian"]:
            return "non-vegetarian"

        if value == "vegan":
            return "vegan"

        if value == "any":
            return "any"

        return ""


# CART TABLE
class CartItem(Base):
    __tablename__ = "cart_items"

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id"), nullable=False)
    dish_id = Column(
        String,
        ForeignKey("dishes.id"),
        nullable=False
    )
    quantity = Column(Integer, default=1, nullable=False)


# ORDER TABLE
class Order(Base):
    __tablename__ = "orders"

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id"), nullable=False)
    confirmation_id = Column(String, unique=True, nullable=False)
    total_amount = Column(Float, nullable=False)
    status = Column(String, default="PLACED", nullable=False)
    delivery_address = Column(String, default="", nullable=False)
    phone = Column(String, default="", nullable=False)
    created_at = Column(DateTime, default=datetime.utcnow, nullable=False)

# ORDER ITEMS TABLE
class OrderItem(Base):
    __tablename__ = "order_items"

    id = Column(Integer, primary_key=True, index=True)
    order_id = Column(Integer, ForeignKey("orders.id"), nullable=False)
    dish_id = Column(
        String,
        ForeignKey("dishes.id"),
        nullable=False
    )
    dish_name = Column(String, nullable=False)
    quantity = Column(Integer, nullable=False)
    price = Column(Float, nullable=False)
    subtotal = Column(Float, nullable=False)


# ORDER CONFIRMATION TABLE
class OrderConfirmation(Base):
    __tablename__ = "order_confirmations"

    id = Column(Integer, primary_key=True, index=True)
    confirmation_id = Column(
        String,
        unique=True,
        nullable=False,
        index=True
    )
    user_id = Column(Integer, ForeignKey("users.id"), nullable=False)
    total_amount = Column(Float, nullable=False)
    cart_hash = Column(String, nullable=False)
    requires_extra_approval = Column(Boolean, default=False, nullable=False)
    confirmed = Column(Boolean, default=False, nullable=False)
    used = Column(Boolean, default=False, nullable=False)
    created_at = Column(DateTime, default=datetime.utcnow, nullable=False)
    expires_at = Column(DateTime, nullable=False)
    order_id = Column(Integer, ForeignKey("orders.id"), nullable=True)


# PASSWORD RESET OTP TABLE
class PasswordResetOTP(Base):
    __tablename__ = "password_reset_otps"

    id = Column(Integer, primary_key=True, index=True)
    email = Column(String, index=True, nullable=False)
    otp_hash = Column(String, nullable=False)
    expires_at = Column(DateTime, nullable=False)
    used = Column(Boolean, default=False, nullable=False)
    attempts = Column(Integer, default=0, nullable=False)
    created_at = Column(DateTime, default=datetime.utcnow, nullable=False)

# CREATE TABLES
Base.metadata.create_all(bind=engine)

# SAFE SQLITE MIGRATION FOR DELIVERY DETAILS
with engine.begin() as connection:
    columns = [
        row[1]
        for row in connection.exec_driver_sql(
            "PRAGMA table_info(orders)"
        ).fetchall()
    ]

    if "delivery_address" not in columns:
        connection.exec_driver_sql(
            "ALTER TABLE orders ADD COLUMN delivery_address TEXT NOT NULL DEFAULT ''"
        )

    if "phone" not in columns:
        connection.exec_driver_sql(
            "ALTER TABLE orders ADD COLUMN phone TEXT NOT NULL DEFAULT ''"
        )

