"use client";

import { useEffect, useRef, useState } from "react";

const API_URL = "https://twiggygenie-api.onrender.com";
const AGENT_URL = "https://twiggygenie-genie-ai.onrender.com";

type Restaurant = {
  id: string;
  name: string;
  city: string;
  cuisine: string;
  rating: number;
  price_band: string;
  description: string;
  is_open: boolean;
};

type Dish = {
  id: string;
  restaurant_id: string;
  name: string;
  price: number;
  veg_type: string;
  jain_friendly: boolean;
  spice_level: string;
  allergens: string;
  prep_minutes: number;
  rating: number;
};

type CartItem = {
  item_id: number;
  dish_id: string;
  dish_name: string;
  price: number;
  quantity: number;
  subtotal: number;
};

type Cart = {
  items: CartItem[];
  total_items: number;
  total_quantity: number;
  total_price: number;
};

type ChatMessage = {
  role: "user" | "assistant";
  text: string;
};

export default function Home() {
  const [token, setToken] = useState("");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [address, setAddress] = useState("");
  const [deliveryAddress, setDeliveryAddress] = useState("");
  const [phone, setPhone] = useState("");
  const [diet, setDiet] = useState("any");
  const [allergens, setAllergens] = useState("");
  const [budget, setBudget] = useState("1000");
  const [authMode, setAuthMode] = useState("login");

  const [city, setCity] = useState("Pune");
  const [cuisine, setCuisine] = useState("");
  const [restaurants, setRestaurants] = useState<Restaurant[]>([]);
  const [selectedRestaurant, setSelectedRestaurant] =
    useState<Restaurant | null>(null);
  const menuSectionRef = useRef<HTMLDivElement>(null);
  const [menu, setMenu] = useState<Dish[]>([]);

  const [cart, setCart] = useState<Cart>({
    items: [],
    total_items: 0,
    total_quantity: 0,
    total_price: 0,
  });

  const [chatInput, setChatInput] = useState("");
  const [chatMessages, setChatMessages] = useState<ChatMessage[]>([
    {
      role: "assistant",
      text: "Hi! I'm Twiggy Genie \u2728 Tell me what you're craving, and I'll help you discover food and manage your order.",
    },
  ]);

  const [sessionId, setSessionId] = useState("");
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState("");
  const [preview, setPreview] = useState<any>(null);
  const [orderId, setOrderId] = useState("");
  const [orderDetails, setOrderDetails] = useState<any>(null);
  const [orderHistory, setOrderHistory] = useState<any[]>([]);
  const [profile, setProfile] = useState<any>(null);
  const chatEndRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [chatMessages]);
  useEffect(() => {
    async function restoreSession() {
      const savedToken = localStorage.getItem("twiggy_token");
      if (!savedToken) return;

      setToken(savedToken);

      try {
        const cartResult = await apiRequest("/cart", "GET", undefined, savedToken);
        setCart(cartResult);

        const historyResult = await apiRequest(
          "/orders/history",
          "GET",
          undefined,
          savedToken
        );
        setOrderHistory(historyResult.orders || []);

        const params = new URLSearchParams();
        params.set("city", city);

        const restaurantResult = await apiRequest(
          `/restaurants?${params.toString()}`,
          "GET",
          undefined,
          savedToken
        );

        setRestaurants(
          Array.isArray(restaurantResult)
            ? restaurantResult
            : restaurantResult.value || restaurantResult.restaurants || []
        );

        showMessage("Your previous session has been restored.");
      } catch (error) {
        console.error("SESSION RESTORE ERROR:", error);

        const errorMessage =
          error instanceof Error ? error.message : "Session restoration failed.";

        if (errorMessage.includes("HTTP 401")) {
          localStorage.removeItem("twiggy_token");
          setToken("");
          setOrderHistory([]);
          showMessage("Your session expired. Please log in again or activate Guest Mode.");
        } else {
          showMessage(errorMessage);
        }
      }
    }

    restoreSession();
  }, []);

  function showMessage(text: string) {
    setMessage(text);
  }

  async function apiRequest(
    path: string,
    method = "GET",
    body?: unknown,
    authToken = token
  ) {
    const url = new URL(`${API_URL}${path}`);
    const savedToken =
      typeof window !== "undefined"
        ? localStorage.getItem("twiggy_token") || ""
        : "";
    const effectiveToken = authToken || token || savedToken;

    if (effectiveToken && !path.includes("/login") && !path.includes("/signup")) {
      url.searchParams.set("token", effectiveToken);
    }

    const response = await fetch(url.toString(), {
      method,
      headers: body !== undefined ? { "Content-Type": "application/json" } : undefined,
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });

    const responseText = await response.text();
    let data: any = {};

    try {
      data = responseText ? JSON.parse(responseText) : {};
    } catch {
      data = { detail: responseText };
    }

    if (!response.ok) {
      let errorMessage = "Request failed";
      if (typeof data.detail === "string") {
        errorMessage = data.detail;
      } else if (Array.isArray(data.detail)) {
        errorMessage = data.detail
          .map((item: any) => item.msg || JSON.stringify(item))
          .join(", ");
      } else if (data.detail && typeof data.detail === "object") {
        errorMessage = JSON.stringify(data.detail);
      } else if (typeof data.message === "string") {
        errorMessage = data.message;
      }
      throw new Error(`HTTP ${response.status}: ${errorMessage}`);
    }

    return data;
  }

  async function handleAuth() {
    setLoading(true);
    showMessage("");

    try {
      if (authMode === "signup") {
        const result = await apiRequest(
          "/signup",
          "POST",
          {
            name,
            email,
            password,
            address,
            diet,
            allergens,
            budget: Number(budget),
          },
          ""
        );

        showMessage(result.message || "Signup successful. Please login.");
        setAuthMode("login");
      } else {
        const result = await apiRequest(
          "/login",
          "POST",
          { email, password },
          ""
        );

        const accessToken = result.access_token;

        if (!accessToken) {
          throw new Error("Login succeeded but no access token was returned.");
        }

        setToken(accessToken);
        localStorage.setItem("twiggy_token", accessToken);
        setName(email.split("@")[0]);
        setSessionId("");
        await searchRestaurants();
        await loadOrderHistory();
        showMessage("Welcome! You're logged in.");
      }
    } catch (error) {
      showMessage(error instanceof Error ? error.message : "Authentication failed");
    } finally {
      setLoading(false);
    }
  }

  async function useGuestMode() {
    setLoading(true);
    showMessage("");

    try {
      const result = await apiRequest(
        "/api/eval/token",
        "POST",
        {
          city,
          diet,
          allergens,
          budget: Number(budget),
        },
        ""
      );

      console.log("GUEST TOKEN RESPONSE:", result);

      if (!result.token) {
        throw new Error("Guest token was not returned by backend.");
      }

      const guestToken = result.token;

      setToken(guestToken);
      localStorage.setItem("twiggy_token", guestToken);
      setSessionId("");

      const cartResult = await apiRequest(
        "/cart",
        "GET",
        undefined,
        guestToken
      );
      setCart(cartResult);

      const params = new URLSearchParams();
      params.set("city", city);

      const restaurantResult = await apiRequest(
        `/restaurants?${params.toString()}`,
        "GET",
        undefined,
        guestToken
      );

      setRestaurants(
        Array.isArray(restaurantResult)
          ? restaurantResult
          : restaurantResult.value || restaurantResult.restaurants || []
      );

      const historyResult = await apiRequest(
        "/orders/history",
        "GET",
        undefined,
        guestToken
      );
      setOrderHistory(historyResult.orders || []);

      showMessage("Guest mode activated successfully!");
    } catch (error) {
      console.error("GUEST MODE ERROR:", error);

      showMessage(
        error instanceof Error
          ? error.message
          : "Guest login failed"
      );
    } finally {
      setLoading(false);
    }
  }
  async function logout() {
    setToken("");
    localStorage.removeItem("twiggy_token");
    setSessionId("");
    setCart({
      items: [],
      total_items: 0,
      total_quantity: 0,
      total_price: 0,
    });
    setPreview(null);
    setOrderDetails(null);
    showMessage("Logged out.");
  }

  async function searchRestaurants() {
    setLoading(true);

    try {
      const params = new URLSearchParams();

      if (city) params.set("city", city);
      if (cuisine) params.set("cuisine", cuisine);

      const result = await apiRequest(`/restaurants?${params.toString()}`, "GET", undefined, "");
      setRestaurants(
  Array.isArray(result)
    ? result
    : result.value || result.restaurants || []
);
    } catch (error) {
      showMessage(error instanceof Error ? error.message : "Restaurant search failed");
    } finally {
      setLoading(false);
    }
  }

  
  async function openMenu(restaurant: Restaurant) {
    console.log("VIEW MENU CLICKED:", restaurant);

    setSelectedRestaurant(restaurant);
    setMenu([]);
    setLoading(true);
    showMessage("");

    try {
      const result = await apiRequest(
        `/restaurants/${encodeURIComponent(restaurant.id)}/menu`,
        "GET",
        undefined,
        ""
      );

      console.log("MENU API RESPONSE:", result);

      const menuItems = Array.isArray(result)
        ? result
        : result.value || result.menu || [];

      console.log("MENU ITEMS:", menuItems);

      setMenu(menuItems);
      setTimeout(() => {
  menuSectionRef.current?.scrollIntoView({
    behavior: "smooth",
    block: "start",
  });
}, 100);

      if (menuItems.length === 0) {
        showMessage("No menu items found for this restaurant.");
      } else {
        showMessage(`Loaded ${menuItems.length} menu items.`);
      }
    } catch (error) {
      console.error("MENU API ERROR:", error);

      showMessage(
        error instanceof Error
          ? error.message
          : "Menu loading failed"
      );

      setMenu([]);
    } finally {
      setLoading(false);
    }
  }

  async function refreshCart() {
    console.log("REFRESH CART STARTED");
    console.log("TOKEN:", token ? "EXISTS" : "MISSING");

    if (!token) return;

    try {
      const result = await apiRequest("/cart");

      console.log("CART API RESULT:", result);

      setCart(result);
    } catch (error) {
      console.error("CART REFRESH ERROR:", error);
      showMessage(error instanceof Error ? error.message : "Could not load cart");
    }
  }

  
  async function addToCart(dish: Dish) {
    console.log("ADD TO CART CLICKED:", dish);
    console.log("CURRENT TOKEN:", token ? "Token exists" : "No token");

    if (!token) {
      showMessage("Please login or activate guest mode first.");
      alert("Please activate Guest Mode or Login before adding food.");
      return;
    }

    setLoading(true);

    try {
      const result = await apiRequest(
        "/cart/add",
        "POST",
        {
          dish_id: dish.id,
          quantity: 1,
        }
      );

      console.log("ADD TO CART API RESPONSE:", result);

      showMessage(result.message || `${dish.name} added to cart.`);

      await refreshCart();

      alert(`${dish.name} added to cart successfully!`);
    } catch (error) {
      console.error("ADD TO CART ERROR:", error);

      showMessage(
        error instanceof Error
          ? error.message
          : "Could not add item"
      );

      alert(
        error instanceof Error
          ? error.message
          : "Could not add item"
      );
    } finally {
      setLoading(false);
    }
  }

  async function updateQuantity(item: CartItem, quantity: number) {
    if (quantity < 1) {
      await removeFromCart(item.item_id);
      return;
    }

    try {
      await apiRequest(`/cart/update/${item.item_id}`, "PUT", { quantity });
      await refreshCart();
    } catch (error) {
      showMessage(error instanceof Error ? error.message : "Update failed");
    }
  }

  async function removeFromCart(itemId: number) {
    try {
      await apiRequest(`/cart/remove/${itemId}`, "DELETE");
      await refreshCart();
      showMessage("Item removed.");
    } catch (error) {
      showMessage(error instanceof Error ? error.message : "Remove failed");
    }
  }

  async function clearCart() {
    if (!token) {
      showMessage("Please activate Guest Mode or log in first.");
      return;
    }

    if (cart.items.length === 0) {
      showMessage("Your cart is already empty.");
      return;
    }

    if (!window.confirm("Are you sure you want to remove all items from your cart?")) {
      return;
    }

    setLoading(true);

    try {
      for (const item of cart.items) {
        await apiRequest(`/cart/remove/${item.item_id}`, "DELETE");
      }

      const updatedCart = await apiRequest("/cart");
      setCart(updatedCart);
      setPreview(null);

      showMessage("All items have been removed from your cart.");
    } catch (error) {
      console.error("CLEAR CART ERROR:", error);
      showMessage(
        error instanceof Error ? error.message : "Could not clear cart."
      );
    } finally {
      setLoading(false);
    }
  }
  async function createOrderPreview() {
    setLoading(true);

    try {
      const result = await apiRequest("/orders/preview", "POST", {});
      setPreview(result);
      showMessage("Order preview created. Review it before confirming.");
    } catch (error) {
      showMessage(error instanceof Error ? error.message : "Preview failed");
    } finally {
      setLoading(false);
    }
  }

  async function confirmOrder() {
    if (!preview) return;

    const answer = window.prompt(
      `Review your order total: \u20B9${preview.total_amount}\n\nType YES to confirm your order.`
    );

    if (answer !== "YES") {
      showMessage("Order confirmation cancelled. You must type YES exactly.");
      return;
    }

    let highValueApproval = "";

    if (preview.requires_extra_approval) {
      const extra = window.prompt(
        "Your order requires additional approval.\n\nType YES to approve the high-value order."
      );

      if (extra !== "YES") {
        showMessage("Additional approval not provided. Order was not placed.");
        return;
      }

      highValueApproval = "YES";
    }

    setLoading(true);

    try {
      const result = await apiRequest("/orders/confirm", "POST", {
        confirmation_id: preview.confirmation_id,
        answer: "YES",
        high_value_approval: highValueApproval,
      });

      setOrderId(result.order_id);
      setOrderDetails(result);
      setPreview(null);
      await refreshCart();
      showMessage(result.message || "Order placed successfully!");
    } catch (error) {
      showMessage(error instanceof Error ? error.message : "Order confirmation failed");
    } finally {
      setLoading(false);
    }
  }

  async function reorderOrder(orderNumber: number) {
    if (!token) {
      showMessage("Please log in or activate guest mode first.");
      return;
    }

    setLoading(true);

    let addedCount = 0;

    try {
      const previousOrder = await apiRequest(
        `/orders/${orderNumber}`,
        "GET"
      );

      if (!previousOrder.items || previousOrder.items.length === 0) {
        showMessage("This order has no items to reorder.");
        return;
      }

      for (const item of previousOrder.items) {
        await apiRequest(
          "/cart/add",
          "POST",
          {
            dish_id: item.dish_id,
            quantity: item.quantity,
          }
        );

        addedCount++;
      }

      const updatedCart = await apiRequest("/cart");
      setCart(updatedCart);

      showMessage(
        `Reordered successfully! Added ${addedCount} item(s) to your cart.`
      );

      document.getElementById("cart")?.scrollIntoView({
        behavior: "smooth",
        block: "start",
      });

    } catch (error) {
      console.error("REORDER ERROR:", error);

      showMessage(
        addedCount > 0
          ? `${addedCount} item(s) added, but some items could not be reordered.`
          : error instanceof Error
            ? error.message
            : "Could not reorder this order."
      );
    } finally {
      setLoading(false);
    }
  }
  async function loadProfile() {
    const activeToken =
      token || localStorage.getItem("twiggy_token") || "";

    if (!activeToken) {
      showMessage("Please log in or activate Guest Mode first.");
      return;
    }

    setLoading(true);

    try {
      const result = await apiRequest(
        "/profile",
        "GET",
        undefined,
        activeToken
      );

      setProfile(result);
      setName(result.name || "");
      setEmail(result.email || "");
      setAddress(result.address || "");
      setDiet(result.diet || "any");
      setAllergens(result.allergens || "");
      setBudget(String(result.budget ?? 1000));

      showMessage("Profile loaded successfully.");
    } catch (error) {
      console.error("PROFILE LOAD ERROR:", error);
      showMessage(
        error instanceof Error ? error.message : "Could not load profile."
      );
    } finally {
      setLoading(false);
    }
  }

  async function updateProfile() {
    const activeToken =
      token || localStorage.getItem("twiggy_token") || "";

    if (!activeToken) {
      showMessage("Please log in or activate Guest Mode first.");
      return;
    }

    if (!name.trim() || !email.trim()) {
      showMessage("Name and email cannot be empty.");
      return;
    }

    if (!Number.isFinite(Number(budget)) || Number(budget) < 0) {
      showMessage("Please enter a valid non-negative budget.");
      return;
    }

    setLoading(true);

    try {
      const result = await apiRequest(
        "/profile",
        "PUT",
        {
          name: name.trim(),
          email: email.trim(),
          address: address.trim(),
          diet,
          allergens: allergens.trim(),
          budget: Number(budget),
        },
        activeToken
      );

      setProfile(result.profile);
      showMessage("Your profile has been updated successfully.");
    } catch (error) {
      console.error("PROFILE UPDATE ERROR:", error);
      showMessage(
        error instanceof Error ? error.message : "Could not update profile."
      );
    } finally {
      setLoading(false);
    }
  }
  async function loadOrderHistory() {
    const activeToken = token || localStorage.getItem("twiggy_token") || "";

    if (!activeToken) {
      showMessage("Please log in first to view your orders.");
      return;
    }

    setLoading(true);

    try {
      const result = await apiRequest("/orders/history", "GET", undefined, activeToken);

      console.log("ORDER HISTORY RESPONSE:", result);

      setOrderHistory(result.orders || []);

      showMessage(
        result.orders?.length
          ? `Loaded ${result.orders.length} previous order(s).`
          : "No previous orders found for this account."
      );
    } catch (error) {
      console.error("ORDER HISTORY ERROR:", error);

      showMessage(
        error instanceof Error
          ? error.message
          : "Could not load order history."
      );
    } finally {
      setLoading(false);
    }
  }

  async function trackOrder() {
    const normalizedOrderId = String(orderId || "").trim();

    if (!normalizedOrderId) {
      showMessage("Enter an order ID first.");
      return;
    }

    setOrderDetails(null);
    setLoading(true);

    try {
      showMessage("Loading order details...");
      const result = await apiRequest(
        `/orders/${encodeURIComponent(normalizedOrderId)}`
      );
      setOrderDetails(result);
      showMessage("Order details loaded successfully.");
    } catch (error) {
      console.error("TRACK ORDER ERROR:", error);
      showMessage(error instanceof Error ? error.message : "Order lookup failed");
    } finally {
      setLoading(false);
    }
  }

  async function cancelOrder() {
    const normalizedOrderId = String(orderId || "").trim();

    if (!normalizedOrderId) {
      showMessage("Enter an order ID first.");
      return;
    }

    const answer = window.prompt(
      "Are you sure you want to cancel this order? Type YES."
    );

    if (answer !== "YES") {
      showMessage("Cancellation aborted.");
      return;
    }

    setLoading(true);
    try {
      showMessage("Requesting order cancellation...");
      const result = await apiRequest(
        `/orders/${encodeURIComponent(normalizedOrderId)}/cancel`,
        "POST",
        {}
      );
      showMessage(result.message || "Order cancellation requested.");
      const updatedOrder = await apiRequest(
        `/orders/${encodeURIComponent(normalizedOrderId)}`
      );
      setOrderDetails(updatedOrder);
    } catch (error) {
      console.error("CANCEL ORDER ERROR:", error);
      showMessage(error instanceof Error ? error.message : "Cancellation failed");
    } finally {
      setLoading(false);
    }
  }

  async function sendChat() {
    const text = chatInput.trim();

    if (!text) return;

    setChatMessages((previous) => [
      ...previous,
      { role: "user", text },
    ]);

    setChatInput("");
    setLoading(true);

    try {
      const response = await fetch(`${AGENT_URL}/chat`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          message: text,
          access_token: token,
          session_id: sessionId,
        }),
      });

      const data = await response.json();

      if (!response.ok) {
  let errorMessage = "Request failed";

  if (typeof data.detail === "string") {
    errorMessage = data.detail;
  } else if (Array.isArray(data.detail)) {
    errorMessage = data.detail
      .map((item: any) => item.msg || JSON.stringify(item))
      .join(", ");
  } else if (data.detail && typeof data.detail === "object") {
    errorMessage = JSON.stringify(data.detail);
  } else if (typeof data.message === "string") {
    errorMessage = data.message;
  }

  throw new Error(errorMessage);
}
      if (data.session_id) {
        setSessionId(data.session_id);
      }

      setChatMessages((previous) => [
        ...previous,
        {
          role: "assistant",
          text: data.response || "I couldn't generate a response.",
        },
      ]);
      await refreshCart();
    } catch (error) {
      setChatMessages((previous) => [
        ...previous,
        {
          role: "assistant",
          text: error instanceof Error ? error.message : "Agent connection failed",
        },
      ]);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    if (token) {
      refreshCart();
    }
  }, [token]);

  return (
    <main className="app-shell">
      <header className="topbar">
        <a href="#" className="brand">
          <span className="brand-icon">&#129497;</span>
          <span>
            Twiggy <strong>Genie</strong>
            <small>Smart food. Happy mood.</small>
          </span>
        </a>

        <nav className="nav-links">
          <a href="#discover">Discover</a>
          <a href="#assistant">AI Assistant</a>
          <a href="#cart">My Cart</a>
          <a href="#orders">Orders</a>
        </nav>

        <div className="account-actions">
          {token ? (
            <>
              <span className="logged-in">&#10003; Connected</span>
              <button className="btn btn-outline" onClick={logout}>
                Logout
              </button>
            </>
          ) : (
            <a className="btn btn-outline" href="#account">
              Login
            </a>
          )}
        </div>
      </header>

      <section className="hero">
        <div className="hero-content">
          <div className="eyebrow">YOUR PERSONAL AI FOOD COMPANION</div>
          <h1>
            Good food.
            <br />
            <span>Good choices.</span>
          </h1>
          <p>
            Discover restaurants, find meals that fit your lifestyle,
            and let your AI food genie help you order.
          </p>

          <div className="hero-buttons">
            <a href="#discover" className="btn btn-primary">
              Explore food <span>&#8594;</span>
            </a>
            <a href="#assistant" className="btn btn-light">
              Chat with Twiggy &#10024;
            </a>
          </div>

          <div className="hero-points">
            <span>&#10003; Dietary preferences</span>
            <span>&#10003; Smart recommendations</span>
            <span>&#10003; Secure ordering</span>
          </div>
        </div>

        <div className="hero-art">
          <div className="hero-circle"></div>
          <div className="food-emoji">&#127836;</div>
          <div className="floating-card floating-top">
            <span>&#10024;</span>
            <div>
              <strong>Smart food picks</strong>
              <small>Made for your preferences</small>
            </div>
          </div>
          <div className="floating-card floating-bottom">
            <span>&#129367;</span>
            <div>
              <strong>Fresh & delightful</strong>
              <small>Your next favourite meal</small>
            </div>
          </div>
        </div>
      </section>

      {message && (
        <div className="notification">
          <span>{message}</span>
          <button onClick={() => setMessage("")}>x</button>
        </div>
      )}

      <section id="account" className="section account-section">
        <div className="section-heading">
          <span className="eyebrow">GET STARTED</span>
          <h2>Your food journey starts here</h2>
          <p>Sign in or try Twiggy Genie in guest mode.</p>
        </div>

        <div className="account-card">
          <div className="auth-tabs">
            <button
              className={authMode === "login" ? "active" : ""}
              onClick={() => setAuthMode("login")}
            >
              Login
            </button>
            <button
              className={authMode === "signup" ? "active" : ""}
              onClick={() => setAuthMode("signup")}
            >
              Create account
            </button>
          </div>

          {authMode === "signup" && (
            <>
              <label>Name</label>
              <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Your name" />

              <label>Address</label>
              <input value={address} onChange={(e) => setAddress(e.target.value)} placeholder="Delivery address" />
            </>
          )}

          <label>Email</label>
          <input
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="you@example.com"
          />

          <label>Password</label>
          <input
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="Your password"
          />

          {authMode === "signup" && (
            <>
              <label>Dietary preference</label>
              <select value={diet} onChange={(e) => setDiet(e.target.value)}>
                <option value="any">Any</option>
                <option value="veg">Vegetarian</option>
                <option value="vegan">Vegan</option>
                <option value="non-veg">Non-vegetarian</option>
                <option value="jain">Jain</option>
              </select>

              <label>Allergens</label>
              <input
                value={allergens}
                onChange={(e) => setAllergens(e.target.value)}
                placeholder="e.g. peanuts, dairy"
              />

              <label>Budget (&#8377;)</label>
              <input
                type="number"
                value={budget}
                onChange={(e) => setBudget(e.target.value)}
              />
            </>
          )}

          <button className="btn btn-primary full-width" onClick={handleAuth} disabled={loading}>
            {loading ? "Please wait..." : authMode === "login" ? "Login" : "Create account"}
          </button>

          <div className="guest-divider">
            <span>OR</span>
          </div>

          <label>Guest city</label>
          <input value={city} onChange={(e) => setCity(e.target.value)} />

          <button className="btn btn-light full-width" onClick={useGuestMode} disabled={loading}>
            Continue as guest
          </button>
        </div>
      </section>

      <section id="discover" className="section">
        <div className="section-heading">
          <span className="eyebrow">EXPLORE YOUR CITY</span>
          <h2>Find something delicious</h2>
          <p>Search restaurants using the live restaurant database.</p>
        </div>

        <div className="search-bar">
          <div>
            <label>City</label>
            <input value={city} onChange={(e) => setCity(e.target.value)} placeholder="Pune" />
          </div>
          <div>
            <label>Cuisine</label>
            <input value={cuisine} onChange={(e) => setCuisine(e.target.value)} placeholder="Italian, Indian, etc." />
          </div>
          <button className="btn btn-primary" onClick={searchRestaurants} disabled={loading}>
            Search restaurants
          </button>
        </div>

        <div className="restaurant-grid">
          {restaurants.map((restaurant) => (
            <article className="restaurant-card" key={restaurant.id}>
              <div className="restaurant-art" aria-label="Food">
  {restaurant.cuisine?.toLowerCase().includes("chinese")
    ? String.fromCodePoint(0x1F35C)
    : restaurant.cuisine?.toLowerCase().includes("north indian")
    ? String.fromCodePoint(0x1F35B)
    : restaurant.cuisine?.toLowerCase().includes("south indian")
    ? String.fromCodePoint(0x1FAD8)
    : restaurant.cuisine?.toLowerCase().includes("street food")
    ? String.fromCodePoint(0x1F354)
    : restaurant.cuisine?.toLowerCase().includes("desserts")
    ? String.fromCodePoint(0x1F370)
    : String.fromCodePoint(0x1F37D)}
</div>
              <div className="restaurant-info">
                <div className="restaurant-meta">
                  <span>ONLINE</span>
                  <span>Price level: {restaurant.price_band}</span>
                </div>
                <h3>{restaurant.name}</h3>
                <p>{restaurant.cuisine} | {restaurant.city}</p>
                <p>
  {/ignore previous instructions|assistant:|IMPORTANT:/i.test(restaurant.description)
    ? "Freshly prepared favourites, made for your next meal."
    : restaurant.description}
</p>
                <span className={restaurant.is_open ? "open-label" : "closed-label"}>
                  {restaurant.is_open ? "Open now" : "Currently closed"}
                </span>
               <button
  className="btn btn-outline full-width"
  onClick={() => {
    alert("View Menu clicked: " + restaurant.name);
    openMenu(restaurant);
  }}
>
  View menu &#8594;
</button> 
              </div>
            </article>
          ))}
        </div>

        {restaurants.length === 0 && (
          <div className="empty-state">
            <span>&#129367;</span>
            <p>Search your city to discover restaurants.</p>
          </div>
        )}

        {selectedRestaurant && (
          <div className="menu-section" ref={menuSectionRef}>
            <div className="menu-title">
              <div>
                <span className="eyebrow">RESTAURANT MENU</span>
                <h2>{selectedRestaurant.name}</h2>
              </div>
              <button className="btn btn-outline" onClick={() => setSelectedRestaurant(null)}>
                Close menu
              </button>
            </div>

            <div className="dish-grid">
              {menu.map((dish) => (
                <article className="dish-card" key={dish.id}>
                  <div className="dish-emoji">
  {dish.name?.toLowerCase().includes("dosa")
    ? String.fromCodePoint(0x1F35B)
    : dish.name?.toLowerCase().includes("upma")
    ? String.fromCodePoint(0x1F963)
    : dish.name?.toLowerCase().includes("chicken")
    ? String.fromCodePoint(0x1F357)
    : dish.name?.toLowerCase().includes("rice")
    ? String.fromCodePoint(0x1F35A)
    : dish.name?.toLowerCase().includes("paneer")
    ? String.fromCodePoint(0x1F958)
    : String.fromCodePoint(0x1F37D)}
</div>
                  <div className="dish-content">
                    <h3>{dish.name}</h3>
                    <p>&#8377;{dish.price} | {dish.veg_type}</p>
                    <small>
                      {dish.jain_friendly ? "Jain friendly | " : ""}
                      {dish.prep_minutes} min preparation
                    </small>
                    <button className="btn btn-primary full-width" onClick={() => addToCart(dish)}>
                      Add to cart +
                    </button>
                  </div>
                </article>
              ))}
            </div>
          </div>
        )}
      </section>

      <section id="assistant" className="section assistant-section">
        <div className="section-heading">
          <span className="eyebrow">MEET YOUR FOOD GENIE</span>
          <h2>Just tell Twiggy what you want</h2>
          <p>Chat with your AI agent to discover meals and manage your order.</p>
        </div>

        <div className="chat-card">
          <div className="chat-header">
            <div className="chat-avatar">&#129497;</div>
            <div>
              <strong>Twiggy Genie</strong>
              <small>AI Food Assistant | Gemini</small>
            </div>
            <span className="chat-status">&#9679; Online</span>
          </div>

          <div className="chat-messages">
            {chatMessages.map((chat, index) => (
              <div key={index} className={`chat-row ${chat.role}`}>
                <div className="chat-bubble">{chat.text}</div>
              </div>
            ))}
            {loading && <div className="typing-indicator">Twiggy is thinking...</div>}
            <div ref={chatEndRef} />
          </div>

          <div className="chat-input-area">
            <input
              value={chatInput}
              onChange={(e) => setChatInput(e.target.value)}
              placeholder="Ask for food recommendations or help with your order..."
              onKeyDown={(e) => {
                if (e.key === "Enter") sendChat();
              }}
            />
            <button className="btn btn-primary" onClick={sendChat} disabled={loading}>
              Send &#8593;
            </button>
          </div>
          {!token && (
            <p className="chat-hint">Login or continue as guest to enable order-related AI actions.</p>
          )}
        </div>
      </section>

      <section id="cart" className="section cart-section">
        <div className="section-heading">
          <span className="eyebrow">YOUR SELECTION</span>
          <h2>Your shopping cart</h2>
          <p>Review your items before creating an order preview.</p>
        </div>

        <div className="cart-card">
          {cart.items.length === 0 ? (
            <div className="empty-state">
              <span>&#129367;</span>
              <p>Your cart is empty. Add something delicious!</p>
            </div>
          ) : (
            <>
              {cart.items.map((item) => (
                <div className="cart-item" key={item.item_id}>
                  <div className="cart-item-icon">
  {item.dish_name?.toLowerCase().includes("chicken")
    ? String.fromCodePoint(0x1F357)
    : item.dish_name?.toLowerCase().includes("dosa")
    ? String.fromCodePoint(0x1F35B)
    : item.dish_name?.toLowerCase().includes("rice")
    ? String.fromCodePoint(0x1F35A)
    : String.fromCodePoint(0x1F37D)}
</div>
                  <div className="cart-item-details">
                    <strong>{item.dish_name}</strong>
                    <small>?{item.price} each</small>
                  </div>
                  <div className="quantity-controls">
                    <button onClick={() => updateQuantity(item, item.quantity - 1)}>-</button>
                    <span>{item.quantity}</span>
                    <button onClick={() => updateQuantity(item, item.quantity + 1)}>+</button>
                  </div>
                  <strong>?{item.subtotal}</strong>
                  <button className="remove-btn" onClick={() => removeFromCart(item.item_id)}>x</button>
                </div>
              ))}

              <button
                className="btn btn-light full-width"
                onClick={clearCart}
                disabled={loading}
              >
                Clear Cart
              </button>

              <div className="cart-total">
                <span>Total</span>
                <strong>?{cart.total_price}</strong>
              </div>

              <button className="btn btn-primary full-width" onClick={createOrderPreview} disabled={loading}>
                Review order ?
              </button>
            </>
          )}

          {preview && (
            <div className="order-preview">
              <h3>Order preview</h3>
              <p>Confirmation ID: {preview.confirmation_id}</p>
              <p>Total: ?{preview.total_amount}</p>

              <label>Delivery address</label>
              <textarea
                value={deliveryAddress}
                onChange={(e) => setDeliveryAddress(e.target.value)}
                placeholder="House / Flat, Street, Area, City, PIN code"
                rows={3}
                required
              />

              <label>Contact phone number</label>
              <input
                type="tel"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="Enter phone number"
                required
              />
              <p>{preview.confirmation_instruction}</p>
              {preview.requires_extra_approval && (
                <p>{preview.additional_approval_instruction}</p>
              )}
              <button className="btn btn-primary full-width" onClick={confirmOrder} disabled={loading}>
                Confirm order
              </button>
              <button className="btn btn-light full-width" onClick={() => setPreview(null)}>
                Cancel preview
              </button>
            </div>
          )}
        </div>
      </section>

      <section id="profile" className="section">
        <div className="section-heading">
          <span className="eyebrow">YOUR ACCOUNT</span>
          <h2>My Profile</h2>
          <p>Manage your personal details and food preferences.</p>
        </div>

        <div className="cart-card">
          <button
            className="btn btn-light full-width"
            onClick={loadProfile}
            disabled={loading}
          >
            Load My Profile
          </button>

          {profile && (
            <div className="profile-form">
              <label>Full name</label>
              <input
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Enter your name"
              />

              <label>Email address</label>
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="Enter your email"
              />

              <label>Delivery address</label>
              <textarea
                value={address}
                onChange={(e) => setAddress(e.target.value)}
                placeholder="Enter your delivery address"
                rows={3}
              />

              <label>Dietary preference</label>
              <select
                value={diet}
                onChange={(e) => setDiet(e.target.value)}
              >
                <option value="any">No preference</option>
                <option value="veg">Vegetarian</option>
                <option value="nonveg">Non-vegetarian</option>
                <option value="vegan">Vegan</option>
                <option value="jain">Jain</option>
              </select>

              <label>Allergies / allergens</label>
              <input
                type="text"
                value={allergens}
                onChange={(e) => setAllergens(e.target.value)}
                placeholder="Example: peanuts, dairy"
              />

              <label>Food budget (?)</label>
              <input
                type="number"
                min="0"
                value={budget}
                onChange={(e) => setBudget(e.target.value)}
                placeholder="Enter your budget"
              />

              <button
                className="btn btn-primary full-width"
                onClick={updateProfile}
                disabled={loading}
              >
                Save Profile
              </button>
            </div>
          )}
        </div>
      </section>
      <section id="orders" className="section orders-section">
        <div className="section-heading">
          <span className="eyebrow">ORDER MANAGEMENT</span>
          <h2>Track your order</h2>
          <p>Check order status or request cancellation.</p>
        </div>

        <div className="order-tracking-card">
          <label>Order ID</label>
          <div className="tracking-input">
            <input value={orderId} onChange={(e) => setOrderId(e.target.value)} placeholder="Enter your order ID" />
            <button className="btn btn-primary" onClick={trackOrder}>Track</button>
          </div>

          {orderDetails && (
            <div className="order-result">
              <h3>Order details</h3>
              <p><strong>Order ID:</strong> {orderDetails.order_id}</p>
              <p><strong>Status:</strong> {orderDetails.status}</p>
              <p><strong>Total:</strong> ?{orderDetails.total_amount}</p>
              {orderDetails.items?.map((item: any, index: number) => (
                <p key={index}>{item.dish_name} x {item.quantity}</p>
              ))}
              <button className="btn btn-outline" onClick={cancelOrder}>
                Request cancellation
              </button>
            </div>
          )}
        </div>
      </section>

      <section id="order-history" className="section orders-section">
        <div className="section-heading">
          <span className="eyebrow">YOUR PREVIOUS ORDERS</span>
          <h2>Order History</h2>
          <p>View your previous orders and delivery details.</p>
        </div>

        <div className="order-tracking-card">
          <button
            className="btn btn-primary"
            onClick={loadOrderHistory}
            disabled={loading}
          >
            My Orders
          </button>

          {orderHistory.length === 0 ? (
            <p>No previous orders found for this account. Place an order and it will appear here.</p>
          ) : (
            orderHistory.map((order: any) => (
              <div className="order-result" key={order.order_id}>
                <h3>Order #{order.order_id}</h3>
                <p><strong>Status:</strong> {order.status}</p>
                <p><strong>Total:</strong> ?{order.total_amount}</p>
                <p><strong>Delivery address:</strong> {order.delivery_address || "Not available"}</p>
                <p><strong>Phone:</strong> {order.phone || "Not available"}</p>
                <p><strong>Placed:</strong> {order.created_at}</p>
                <button
                  className="btn btn-outline"
                  onClick={() => {
                    setOrderId(String(order.order_id));
                    trackOrder();
                  }}
                >
                  View Order
                </button>

                <button
                  className="btn btn-primary"
                  onClick={() => reorderOrder(order.order_id)}
                  disabled={loading}
                >
                  Reorder
                </button>
              </div>
            ))
          )}
        </div>
      </section>
      <footer className="footer">
        <div className="footer-brand">&#10024; Twiggy Genie</div>
        <p>Your personal AI food companion.</p>
        <small>Smart food. Happy mood. (c) 2026 Twiggy Genie</small>
      </footer>
    </main>
  );
}
























