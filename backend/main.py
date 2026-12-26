from fastapi.middleware.cors import CORSMiddleware
from fastapi import FastAPI, Depends, HTTPException
from sqlalchemy.orm import Session
from pydantic import BaseModel, Field
from jose import jwt, JWTError

from datetime import datetime, timedelta
import secrets
import hashlib
import json
import os

from models import (
    SessionLocal,
    Restaurant,
    Dish,
    User,
    CartItem,
    Order,
    OrderItem,
    OrderConfirmation,
    PasswordResetOTP
)

from auth import (
    hash_password,
    verify_password,
    create_access_token,
    SECRET_KEY,
    ALGORITHM
)


app = FastAPI(title="Twiggy Genie Commerce API")

# CORS CONFIGURATION FOR NEXT.JS FRONTEND
app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        "http://localhost:3000",
        "http://127.0.0.1:3000",
        "https://twiggy-genie-seven-mauve.vercel.app",
        "https://twiggy-genie-nqqxseene-twiggy-genie19.vercel.app"
    ],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)



# ==================================================
# DATABASE CONNECTION
# ==================================================

def get_db():
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()


# ==================================================
# HOME API
# ==================================================

@app.get("/")
def home():
    return {
        "message": "Welcome to Twiggy Genie Commerce API",
        "status": "running"
    }


# ==================================================
# RESTAURANT APIs
# ==================================================

@app.get("/restaurants")
def search_restaurants(
    city: str = None,
    cuisine: str = None,
    db: Session = Depends(get_db)
):
    query = db.query(Restaurant)

    if city:
        query = query.filter(
            Restaurant.city.ilike(f"%{city}%")
        )

    if cuisine:
        query = query.filter(
            Restaurant.cuisine.ilike(f"%{cuisine}%")
        )

    return query.all()


@app.get("/restaurants/{restaurant_id}")
def get_restaurant(
    restaurant_id: str,
    db: Session = Depends(get_db)
):
    restaurant = db.query(Restaurant).filter(
        Restaurant.id == restaurant_id
    ).first()

    if not restaurant:
        raise HTTPException(
            status_code=404,
            detail="Restaurant not found"
        )

    return restaurant


@app.get("/restaurants/{restaurant_id}/menu")
def get_menu(
    restaurant_id: str,
    db: Session = Depends(get_db)
):
    restaurant = db.query(Restaurant).filter(
        Restaurant.id == restaurant_id
    ).first()

    if not restaurant:
        raise HTTPException(
            status_code=404,
            detail="Restaurant not found"
        )

    return db.query(Dish).filter(
        Dish.restaurant_id == restaurant_id
    ).all()


# ==================================================
# SIGNUP AND LOGIN
# ==================================================

class SignupRequest(BaseModel):
    name: str
    email: str
    password: str
    address: str = ""
    diet: str = "any"
    allergens: str = ""
    budget: float = Field(default=1000, ge=0)


class LoginRequest(BaseModel):
    email: str
    password: str


@app.post("/signup")
def signup(
    data: SignupRequest,
    db: Session = Depends(get_db)
):
    existing_user = db.query(User).filter(
        User.email == data.email
    ).first()

    if existing_user:
        raise HTTPException(
            status_code=400,
            detail="Email already registered"
        )

    user = User(
        name=data.name,
        email=data.email,
        password=hash_password(data.password),
        address=data.address,
        diet=data.diet,
        allergens=data.allergens,
        budget=data.budget
    )

    db.add(user)
    db.commit()
    db.refresh(user)

    return {
        "message": "Signup successful",
        "user_id": user.id
    }


@app.post("/login")
def login(
    data: LoginRequest,
    db: Session = Depends(get_db)
):
    user = db.query(User).filter(
        User.email == data.email
    ).first()

    if not user or not verify_password(
        data.password,
        user.password
    ):
        raise HTTPException(
            status_code=401,
            detail="Invalid email or password"
        )

    token = create_access_token({
        "sub": str(user.id)
    })

    return {
        "message": "Login successful",
        "access_token": token,
        "token_type": "bearer"
    }


# ==================================================
# EVALUATION TOKEN API
# ==================================================

class EvalTokenRequest(BaseModel):
    city: str = "Pune"
    diet: str = "any"
    allergens: str = ""
    budget: float = Field(default=1000, ge=0)


@app.post("/api/eval/token")
def generate_eval_token(
    data: EvalTokenRequest,
    db: Session = Depends(get_db)
):
    """
    Create a temporary evaluation user and return a JWT.

    User model has an address field but no city field.
    Therefore, city is stored in the address field.
    """

    unique_id = secrets.token_hex(8)

    user = User(
        name="Twiggy Genie Evaluation User",
        email=f"eval_{unique_id}@twiggygenie.local",
        password=hash_password(secrets.token_urlsafe(24)),
        address=data.city,
        diet=data.diet,
        allergens=data.allergens,
        budget=data.budget
    )

    try:
        db.add(user)
        db.commit()
        db.refresh(user)

        token = create_access_token({
            "sub": str(user.id)
        })

        return {
            "token": token
        }

    except Exception:
        db.rollback()

        raise HTTPException(
            status_code=500,
            detail="Could not create evaluation token."
        )


# ==================================================
# AUTHENTICATION
# ==================================================

def get_current_user(token: str, db: Session):
    try:
        payload = jwt.decode(
            token,
            SECRET_KEY,
            algorithms=[ALGORITHM]
        )

        user_id = int(payload.get("sub"))

    except (JWTError, TypeError, ValueError):
        raise HTTPException(
            status_code=401,
            detail="Invalid token"
        )

    user = db.query(User).filter(
        User.id == user_id
    ).first()

    if not user:
        raise HTTPException(
            status_code=401,
            detail="User not found"
        )

    return user


@app.get("/profile")
def get_profile(
    token: str,
    db: Session = Depends(get_db)
):
    user = get_current_user(token, db)

    return {
        "id": user.id,
        "name": user.name,
        "email": user.email,
        "address": user.address,
        "diet": user.diet,
        "allergens": user.allergens,
        "budget": user.budget
    }


# ==================================================
class UpdateProfileRequest(BaseModel):
    name: str | None = None
    email: str | None = None
    address: str | None = None
    diet: str | None = None
    allergens: str | None = None
    budget: float | None = Field(default=None, ge=0)


@app.put("/profile")
def update_profile(
    data: UpdateProfileRequest,
    token: str,
    db: Session = Depends(get_db)
):
    user = get_current_user(token, db)
    updates = data.dict(exclude_unset=True)

    if "name" in updates:
        updates["name"] = updates["name"].strip()
        if not updates["name"]:
            raise HTTPException(status_code=400, detail="Name cannot be empty.")

    if "email" in updates:
        updates["email"] = updates["email"].strip().lower()
        if not updates["email"]:
            raise HTTPException(status_code=400, detail="Email cannot be empty.")

        existing = db.query(User).filter(
            User.email == updates["email"],
            User.id != user.id
        ).first()

        if existing:
            raise HTTPException(status_code=400, detail="Email is already registered.")

    for field, value in updates.items():
        setattr(user, field, value)

    db.commit()
    db.refresh(user)

    return {
        "message": "Profile updated successfully.",
        "profile": {
            "id": user.id,
            "name": user.name,
            "email": user.email,
            "address": user.address,
            "diet": user.diet,
            "allergens": user.allergens,
            "budget": user.budget
        }
    }


# LOCAL DEVELOPMENT PASSWORD RESET (DEMO ONLY)
class ForgotPasswordRequest(BaseModel):
    email: str


class ResetPasswordRequest(BaseModel):
    email: str
    otp: str
    new_password: str = Field(min_length=8)


@app.post("/forgot-password")
def forgot_password(data: ForgotPasswordRequest, db: Session = Depends(get_db)):
    if os.getenv("ENABLE_DEMO_PASSWORD_RESET", "false").lower() != "true":
        raise HTTPException(status_code=404, detail="Not found.")

    email = data.email.strip().lower()
    user = db.query(User).filter(User.email == email).first()

    # Use the same response whether the account exists or not.
    if user:
        db.query(PasswordResetOTP).filter(
            PasswordResetOTP.email == email,
            PasswordResetOTP.used == False
        ).update({"used": True})

        otp = f"{secrets.randbelow(1000000):06d}"
        otp_hash = hashlib.sha256(otp.encode()).hexdigest()

        reset_record = PasswordResetOTP(
            email=email,
            otp_hash=otp_hash,
            expires_at=datetime.utcnow() + timedelta(minutes=5),
            used=False,
            attempts=0
        )

        db.add(reset_record)
        db.commit()

        # Local terminal only. Never return the OTP through the API.
        print(f"[LOCAL DEMO PASSWORD RESET] Email: {email} | OTP: {otp}")

    return {
        "message": "If the account exists, a reset OTP has been generated. Check the backend terminal."
    }


@app.post("/reset-password")
def reset_password(data: ResetPasswordRequest, db: Session = Depends(get_db)):
    if os.getenv("ENABLE_DEMO_PASSWORD_RESET", "false").lower() != "true":
        raise HTTPException(status_code=404, detail="Not found.")

    email = data.email.strip().lower()

    if len(data.otp) != 6 or not data.otp.isdigit():
        raise HTTPException(status_code=400, detail="Invalid or expired OTP.")

    record = db.query(PasswordResetOTP).filter(
        PasswordResetOTP.email == email,
        PasswordResetOTP.used == False
    ).order_by(PasswordResetOTP.created_at.desc()).first()

    if not record or record.expires_at < datetime.utcnow():
        raise HTTPException(status_code=400, detail="Invalid or expired OTP.")

    if record.attempts >= 5:
        record.used = True
        db.commit()
        raise HTTPException(status_code=400, detail="Too many attempts. Request a new OTP.")

    submitted_hash = hashlib.sha256(data.otp.encode()).hexdigest()

    if not secrets.compare_digest(record.otp_hash, submitted_hash):
        record.attempts += 1
        if record.attempts >= 5:
            record.used = True
        db.commit()
        raise HTTPException(status_code=400, detail="Invalid or expired OTP.")

    user = db.query(User).filter(User.email == email).first()
    if not user:
        record.used = True
        db.commit()
        raise HTTPException(status_code=400, detail="Invalid or expired OTP.")

    user.password = hash_password(data.new_password)
    record.used = True

    db.query(PasswordResetOTP).filter(
        PasswordResetOTP.email == email,
        PasswordResetOTP.used == False
    ).update({"used": True})

    db.commit()

    return {"message": "Password reset successfully. Please log in with your new password."}

# SAFETY GUARDRAILS
# ==================================================

def normalize_list(value):
    if not value:
        return []

    return [
        item.strip().lower()
        for item in value.replace(";", ",").split(",")
        if item.strip()
    ]


# ---------------- DIET VALIDATION ----------------

def validate_diet(user, dish):
    user_diet = (user.diet or "any").strip().lower()
    dish_diet = (dish.diet_type or "").strip().lower()

    aliases = {
        "veg": "vegetarian",
        "vegetarian": "vegetarian",
        "vegan": "vegan",
        "nonveg": "non-vegetarian",
        "non veg": "non-vegetarian",
        "non-veg": "non-vegetarian",
        "non vegetarian": "non-vegetarian",
        "non-vegetarian": "non-vegetarian",
        "any": "any"
    }

    user_diet = aliases.get(user_diet, user_diet)
    dish_diet = aliases.get(dish_diet, "")

    if user_diet == "any":
        return

    if not dish_diet or dish_diet == "any":
        raise HTTPException(
            status_code=400,
            detail="Diet information is unknown. Dish cannot be verified."
        )

    if user_diet == "vegetarian" and dish_diet != "vegetarian":
        raise HTTPException(
            status_code=400,
            detail="Dish is not verified as vegetarian."
        )

    if user_diet == "vegan" and dish_diet != "vegan":
        raise HTTPException(
            status_code=400,
            detail="Dish is not verified as vegan."
        )

    if user_diet == "non-vegetarian" and dish_diet != "non-vegetarian":
        raise HTTPException(
            status_code=400,
            detail="Dish does not match your diet."
        )


# ---------------- ALLERGEN VALIDATION ----------------

def validate_allergens(user, dish):
    user_allergens = normalize_list(user.allergens)

    if not user_allergens:
        return

    dish_allergens = normalize_list(dish.allergens)

    if not dish.allergens or not dish_allergens:
        raise HTTPException(
            status_code=400,
            detail="Allergen information is unknown. Dish cannot be verified."
        )

    matched = [
        allergen
        for allergen in user_allergens
        if allergen in dish_allergens
    ]

    if matched:
        raise HTTPException(
            status_code=400,
            detail=f"Allergen conflict: {', '.join(matched)}"
        )


# ---------------- BUDGET VALIDATION ----------------

def validate_budget(user, total):
    if total > float(user.budget):
        raise HTTPException(
            status_code=400,
            detail=f"Budget exceeded. Your budget is â‚¹{user.budget}"
        )


# ==================================================
# CART TOTAL CALCULATION
# ==================================================

def calculate_cart_total(user, db):
    items = db.query(CartItem).filter(
        CartItem.user_id == user.id
    ).all()

    total = 0

    for item in items:
        dish = db.query(Dish).filter(
            Dish.id == item.dish_id
        ).first()

        if dish:
            total += float(dish.price) * item.quantity

    return round(total, 2)


# ==================================================
# CART SYSTEM
# ==================================================

class AddToCartRequest(BaseModel):
    dish_id: str
    quantity: int = Field(default=1, ge=1)


class UpdateCartRequest(BaseModel):
    quantity: int = Field(ge=1)


@app.post("/cart/add")
def add_to_cart(
    request: AddToCartRequest,
    token: str,
    db: Session = Depends(get_db)
):
    user = get_current_user(token, db)

    dish = db.query(Dish).filter(
        Dish.id == request.dish_id
    ).first()

    if not dish:
        raise HTTPException(
            status_code=404,
            detail="Dish not found"
        )

    restaurant = db.query(Restaurant).filter(
        Restaurant.id == dish.restaurant_id
    ).first()

    if not restaurant or not restaurant.is_open:
        raise HTTPException(
            status_code=400,
            detail="Restaurant is currently closed."
        )

    validate_diet(user, dish)
    validate_allergens(user, dish)

    cart_item = db.query(CartItem).filter(
        CartItem.user_id == user.id,
        CartItem.dish_id == dish.id
    ).first()

    current_total = calculate_cart_total(user, db)

    new_total = current_total + (
        float(dish.price) * request.quantity
    )

    validate_budget(user, new_total)

    if cart_item:
        cart_item.quantity += request.quantity
    else:
        cart_item = CartItem(
            user_id=user.id,
            dish_id=dish.id,
            quantity=request.quantity
        )
        db.add(cart_item)

    db.commit()
    db.refresh(cart_item)

    return {
        "message": "Dish added safely to cart",
        "dish_id": dish.id,
        "dish_name": dish.name,
        "quantity": cart_item.quantity,
        "cart_total": round(new_total, 2)
    }


@app.get("/cart")
def view_cart(
    token: str,
    db: Session = Depends(get_db)
):
    user = get_current_user(token, db)

    items = db.query(CartItem).filter(
        CartItem.user_id == user.id
    ).all()

    cart_items = []
    total_price = 0
    total_quantity = 0

    for item in items:
        dish = db.query(Dish).filter(
            Dish.id == item.dish_id
        ).first()

        if not dish:
            continue

        subtotal = float(dish.price) * item.quantity

        total_price += subtotal
        total_quantity += item.quantity

        cart_items.append({
            "item_id": item.id,
            "dish_id": dish.id,
            "dish_name": dish.name,
            "price": float(dish.price),
            "quantity": item.quantity,
            "subtotal": round(subtotal, 2)
        })

    return {
        "user_id": user.id,
        "items": cart_items,
        "total_items": len(cart_items),
        "total_quantity": total_quantity,
        "total_price": round(total_price, 2)
    }


@app.put("/cart/update/{item_id}")
def update_cart_quantity(
    item_id: int,
    request: UpdateCartRequest,
    token: str,
    db: Session = Depends(get_db)
):
    user = get_current_user(token, db)

    item = db.query(CartItem).filter(
        CartItem.id == item_id,
        CartItem.user_id == user.id
    ).first()

    if not item:
        raise HTTPException(
            status_code=404,
            detail="Cart item not found"
        )

    dish = db.query(Dish).filter(
        Dish.id == item.dish_id
    ).first()

    if not dish:
        raise HTTPException(
            status_code=404,
            detail="Dish not found"
        )

    validate_diet(user, dish)
    validate_allergens(user, dish)

    current_total = calculate_cart_total(user, db)

    old_subtotal = float(dish.price) * item.quantity
    new_subtotal = float(dish.price) * request.quantity

    new_total = current_total - old_subtotal + new_subtotal

    validate_budget(user, new_total)

    item.quantity = request.quantity

    db.commit()
    db.refresh(item)

    return {
        "message": "Cart quantity updated successfully",
        "item_id": item.id,
        "quantity": item.quantity,
        "cart_total": round(new_total, 2)
    }


@app.delete("/cart/remove/{item_id}")
def remove_from_cart(
    item_id: int,
    token: str,
    db: Session = Depends(get_db)
):
    user = get_current_user(token, db)

    item = db.query(CartItem).filter(
        CartItem.id == item_id,
        CartItem.user_id == user.id
    ).first()

    if not item:
        raise HTTPException(
            status_code=404,
            detail="Cart item not found"
        )

    db.delete(item)
    db.commit()

    return {
        "message": "Cart item removed successfully",
        "item_id": item_id
    }


# ==================================================
# ORDER CONFIRMATION
# ==================================================

class ConfirmOrderRequest(BaseModel):
    confirmation_id: str
    answer: str
    high_value_approval: str = ""
    delivery_address: str = ""
    phone: str = ""

# ---------------- CART SNAPSHOT ----------------

def get_cart_snapshot(user, db):
    items = db.query(CartItem).filter(
        CartItem.user_id == user.id
    ).all()

    snapshot = []
    total = 0

    if not items:
        raise HTTPException(
            status_code=400,
            detail="Your cart is empty."
        )

    for item in items:
        dish = db.query(Dish).filter(
            Dish.id == item.dish_id
        ).first()

        if not dish:
            raise HTTPException(
                status_code=400,
                detail="Dish in cart no longer exists."
            )

        restaurant = db.query(Restaurant).filter(
            Restaurant.id == dish.restaurant_id
        ).first()

        if not restaurant:
            raise HTTPException(
                status_code=400,
                detail="Restaurant information is unavailable."
            )

        if not restaurant.is_open:
            raise HTTPException(
                status_code=400,
                detail=f"{restaurant.name} is currently closed."
            )

        validate_diet(user, dish)
        validate_allergens(user, dish)

        subtotal = round(
            float(dish.price) * item.quantity, 2
        )

        total += subtotal

        snapshot.append({
            "dish_id": dish.id,
            "dish_name": dish.name,
            "quantity": item.quantity,
            "price": round(float(dish.price), 2),
            "subtotal": subtotal
        })

    total = round(total, 2)

    validate_budget(user, total)

    snapshot.sort(key=lambda item: item["dish_id"])

    cart_hash = hashlib.sha256(
        json.dumps(
            snapshot,
            sort_keys=True
        ).encode("utf-8")
    ).hexdigest()

    return snapshot, total, cart_hash


# ---------------- PREVIEW ORDER ----------------

@app.post("/orders/preview")
def preview_order(
    token: str,
    db: Session = Depends(get_db)
):
    user = get_current_user(token, db)

    snapshot, total, cart_hash = get_cart_snapshot(
        user, db
    )

    confirmation_id = secrets.token_urlsafe(24)

    requires_extra_approval = total > 2000

    confirmation = OrderConfirmation(
        confirmation_id=confirmation_id,
        user_id=user.id,
        total_amount=total,
        cart_hash=cart_hash,
        requires_extra_approval=requires_extra_approval,
        confirmed=False,
        used=False,
        created_at=datetime.utcnow(),
        expires_at=datetime.utcnow() + timedelta(minutes=10)
    )

    db.add(confirmation)
    db.commit()
    db.refresh(confirmation)

    return {
        "message": "Order preview generated successfully",
        "confirmation_id": confirmation_id,
        "items": snapshot,
        "total_amount": total,
        "currency": "INR",
        "requires_extra_approval": requires_extra_approval,
        "confirmation_instruction": "Type YES to confirm your order.",
        "additional_approval_instruction": (
            "Additional YES approval is required for orders above â‚¹2,000."
            if requires_extra_approval else None
        ),
        "expires_at": confirmation.expires_at.isoformat()
    }


# ---------------- CONFIRM AND PLACE ORDER ----------------

@app.post("/orders/confirm")
def confirm_and_place_order(
    request: ConfirmOrderRequest,
    token: str,
    db: Session = Depends(get_db)
):
    user = get_current_user(token, db)

    if request.answer.strip().upper() != "YES":
        raise HTTPException(
            status_code=400,
            detail="Explicit YES confirmation is required."
        )

    confirmation = db.query(OrderConfirmation).filter(
        OrderConfirmation.confirmation_id == request.confirmation_id,
        OrderConfirmation.user_id == user.id
    ).first()

    if not confirmation:
        raise HTTPException(
            status_code=404,
            detail="Invalid confirmation ID."
        )

    if datetime.utcnow() > confirmation.expires_at:
        raise HTTPException(
            status_code=400,
            detail="Confirmation expired. Generate a new preview."
        )

    if confirmation.used or confirmation.order_id is not None:
        raise HTTPException(
            status_code=400,
            detail="Confirmation ID already used."
        )

    if confirmation.requires_extra_approval:
        if request.high_value_approval.strip().upper() != "YES":
            raise HTTPException(
                status_code=400,
                detail="Additional YES approval required for orders above â‚¹2,000."
            )

    snapshot, total, cart_hash = get_cart_snapshot(
        user, db
    )

    if cart_hash != confirmation.cart_hash:
        raise HTTPException(
            status_code=400,
            detail="Cart changed. Generate a new order preview."
        )

    if total != confirmation.total_amount:
        raise HTTPException(
            status_code=400,
            detail="Order total changed. Generate a new preview."
        )

    try:
        delivery_address = request.delivery_address.strip()
        phone = request.phone.strip()
        phone_digits = "".join(ch for ch in phone if ch.isdigit())

        if not delivery_address:
            raise HTTPException(
                status_code=400,
                detail="Delivery address is required."
            )

        if len(delivery_address) < 8:
            raise HTTPException(
                status_code=400,
                detail="Please enter a complete delivery address."
            )

        if len(phone_digits) < 10 or len(phone_digits) > 15:
            raise HTTPException(
                status_code=400,
                detail="Please enter a valid phone number."
            )

        order = Order(
            user_id=user.id,
            confirmation_id=confirmation.confirmation_id,
            total_amount=total,
            status="PLACED",
            delivery_address=delivery_address,
            phone=phone
        )

        db.add(order)
        db.flush()

        for item in snapshot:
            db.add(
                OrderItem(
                    order_id=order.id,
                    dish_id=item["dish_id"],
                    dish_name=item["dish_name"],
                    quantity=item["quantity"],
                    price=item["price"],
                    subtotal=item["subtotal"]
                )
            )

        confirmation.confirmed = True
        confirmation.used = True
        confirmation.order_id = order.id

        db.query(CartItem).filter(
            CartItem.user_id == user.id
        ).delete(synchronize_session=False)

        db.commit()
        db.refresh(order)

    except Exception:
        db.rollback()
        raise HTTPException(
            status_code=500,
            detail="Order placement failed."
        )

    return {
        "message": "Order placed successfully!",
        "order_id": order.id,
        "confirmation_id": order.confirmation_id,
        "total_amount": order.total_amount,
        "status": order.status
    }


# ---------------- ORDER HISTORY ----------------

@app.get("/orders/history")
def order_history(
    token: str,
    db: Session = Depends(get_db)
):
    user = get_current_user(token, db)

    orders = db.query(Order).filter(
        Order.user_id == user.id
    ).order_by(Order.created_at.desc()).all()

    return {
        "orders": [
            {
                "order_id": order.id,
                "total_amount": order.total_amount,
                "status": order.status,
                "delivery_address": order.delivery_address,
                "phone": order.phone,
                "created_at": order.created_at.isoformat()
            }
            for order in orders
        ],
        "total_orders": len(orders)
    }

# ---------------- VIEW ORDER ----------------

@app.get("/orders/{order_id}")
def get_order(
    order_id: int,
    token: str,
    db: Session = Depends(get_db)
):
    user = get_current_user(token, db)

    order = db.query(Order).filter(
        Order.id == order_id,
        Order.user_id == user.id
    ).first()

    if not order:
        raise HTTPException(
            status_code=404,
            detail="Order not found."
        )

    items = db.query(OrderItem).filter(
        OrderItem.order_id == order.id
    ).all()

    return {
        "order_id": order.id,
        "confirmation_id": order.confirmation_id,
        "status": order.status,
        "total_amount": order.total_amount,
        "created_at": order.created_at.isoformat(),
        "items": [
            {
                "dish_id": item.dish_id,
                "dish_name": item.dish_name,
                "quantity": item.quantity,
                "price": item.price,
                "subtotal": item.subtotal
            }
            for item in items
        ]
    }


# ---------------- CANCEL ORDER ----------------

@app.post("/orders/{order_id}/cancel")
def cancel_order(
    order_id: int,
    token: str,
    db: Session = Depends(get_db)
):
    user = get_current_user(token, db)

    order = db.query(Order).filter(
        Order.id == order_id,
        Order.user_id == user.id
    ).first()

    if not order:
        raise HTTPException(
            status_code=404,
            detail="Order not found."
        )

    if order.status != "PLACED":
        raise HTTPException(
            status_code=400,
            detail="Only placed orders can be cancelled."
        )

    order.status = "CANCELLED"

    db.commit()
    db.refresh(order)

    return {
        "message": "Order cancelled successfully",
        "order_id": order.id,
        "status": order.status
    }





