
import os
import httpx
from mcp.server.fastmcp import FastMCP
from mcp.server.transport_security import TransportSecuritySettings

API_BASE_URL = os.getenv(
    "TWIGGY_API_URL",
    "http://127.0.0.1:8000"
)

mcp = FastMCP(
    "Twiggy Genie",
    transport_security=TransportSecuritySettings(
        enable_dns_rebinding_protection=False,
        allowed_hosts=[
            "twiggygenie-mcp-server.onrender.com",
            "twiggygenie-mcp-server.onrender.com:*",
            "localhost:*",
            "127.0.0.1:*",
        ],
    ),
)


# COMMON API CALL FUNCTION
async def call_api(method: str, endpoint: str, **kwargs):
    async with httpx.AsyncClient(timeout=30.0) as client:
        response = await client.request(
            method,
            f"{API_BASE_URL}{endpoint}",
            **kwargs
        )

        try:
            data = response.json()
        except ValueError:
            data = {"message": response.text}

        if response.is_error:
            return {
                "success": False,
                "status_code": response.status_code,
                "error": data
            }

        return {
            "success": True,
            "data": data
        }


# TOOL 1: SEARCH RESTAURANTS
@mcp.tool()
async def search_restaurants(
    city: str = "",
    cuisine: str = ""
) -> dict:
    params = {}

    if city:
        params["city"] = city

    if cuisine:
        params["cuisine"] = cuisine

    return await call_api(
        "GET",
        "/restaurants",
        params=params
    )


# TOOL 2: GET RESTAURANT MENU
@mcp.tool()
async def get_menu(restaurant_id: str) -> dict:
    return await call_api(
        "GET",
        f"/restaurants/{restaurant_id}/menu"
    )


# TOOL 3: ADD DISH TO CART
@mcp.tool()
async def add_to_cart(
    access_token: str,
    dish_id: str,
    quantity: int = 1
) -> dict:
    return await call_api(
        "POST",
        "/cart/add",
        params={"token": access_token},
        json={
            "dish_id": dish_id,
            "quantity": quantity
        }
    )


# TOOL 4: VIEW CART
@mcp.tool()
async def view_cart(access_token: str) -> dict:
    return await call_api(
        "GET",
        "/cart",
        params={"token": access_token}
    )


# TOOL 5: PREVIEW ORDER
@mcp.tool()
async def preview_order(access_token: str) -> dict:
    return await call_api(
        "POST",
        "/orders/preview",
        params={"token": access_token}
    )


# TOOL 6: PLACE ORDER
@mcp.tool()
async def place_order(
    access_token: str,
    confirmation_id: str,
    answer: str,
    high_value_approval: str = ""
) -> dict:
    return await call_api(
        "POST",
        "/orders/confirm",
        params={"token": access_token},
        json={
            "confirmation_id": confirmation_id,
            "answer": answer,
            "high_value_approval": high_value_approval
        }
    )


# TOOL 7: TRACK ORDER
@mcp.tool()
async def track_order(
    access_token: str,
    order_id: int
) -> dict:
    return await call_api(
        "GET",
        f"/orders/{order_id}",
        params={"token": access_token}
    )


# TOOL 8: CANCEL ORDER
@mcp.tool()
async def cancel_order(
    access_token: str,
    order_id: int
) -> dict:
    return await call_api(
        "POST",
        f"/orders/{order_id}/cancel",
        params={"token": access_token}
    )


# MCP SERVER
app = mcp.streamable_http_app()
