"use strict";

/* ==========================================================
   RENTNEST - FRONTEND JAVASCRIPT
   ========================================================== */

document.addEventListener("DOMContentLoaded", () => {

  /* ========================================================
     1. HELPERS
     ======================================================== */

  const $ = (selector) => document.querySelector(selector);

  const $$ = (selector) =>
    Array.from(document.querySelectorAll(selector));

  const money = (amount) =>
    "₹" + Number(amount || 0).toLocaleString("en-IN");

  const today = () => {
    const date = new Date();

    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, "0");
    const day = String(date.getDate()).padStart(2, "0");

    return `${year}-${month}-${day}`;
  };

  const generateId = (prefix) =>
    `${prefix}-${Date.now()}-${Math.random()
      .toString(36)
      .slice(2, 8)}`;

  const readStorage = (key, fallback) => {
    try {
      const value = localStorage.getItem(key);
      return value ? JSON.parse(value) : fallback;
    } catch {
      return fallback;
    }
  };

  const saveStorage = (key, value) => {
    try {
      localStorage.setItem(key, JSON.stringify(value));
      return true;
    } catch {
      showToast("Unable to save data in this browser.");
      return false;
    }
  };

  const showToast = (message) => {
    const toast = $("#toast");

    if (!toast) return;

    toast.textContent = message;
    toast.hidden = false;

    clearTimeout(showToast.timer);

    showToast.timer = setTimeout(() => {
      toast.hidden = true;
    }, 3500);
  };

  const showMessage = (selector, message) => {
    const element = $(selector);

    if (element) {
      element.textContent = message;
    }
  };

  const createElement = (tag, className, text) => {
    const element = document.createElement(tag);

    if (className) element.className = className;

    if (text !== undefined) {
      element.textContent = text;
    }

    return element;
  };

  const appendText = (parent, tag, className, text) => {
    const element = createElement(tag, className, text);

    parent.appendChild(element);

    return element;
  };

  const emptyMessage = (container, message) => {
    container.replaceChildren(
      createElement("p", "empty-state", message)
    );
  };

  const safeArray = (value) =>
    Array.isArray(value) ? value : [];


  /* ========================================================
     2. SAMPLE PRODUCT DATA
     ======================================================== */

  const initialProducts = [

    {
      id: "sofa-001",
      name: "Comfort 3-Seater Sofa",
      category: "Furniture",
      monthlyRent: 899,
      deposit: 1500,
      stock: 5,
      tenures: [3, 6, 12],
      icon: "🛋️",
      description:
        "A comfortable three-seater sofa for your living room."
    },

    {
      id: "bed-001",
      name: "Queen Size Bed",
      category: "Furniture",
      monthlyRent: 1099,
      deposit: 2000,
      stock: 4,
      tenures: [3, 6, 12],
      icon: "🛏️",
      description:
        "A sturdy queen-size bed for comfortable everyday living."
    },

    {
      id: "table-001",
      name: "Study Table",
      category: "Furniture",
      monthlyRent: 499,
      deposit: 800,
      stock: 8,
      tenures: [3, 6, 12],
      icon: "🪑",
      description:
        "A practical study table for work, reading, and learning."
    },

    {
      id: "fridge-001",
      name: "Double Door Refrigerator",
      category: "Appliances",
      monthlyRent: 1199,
      deposit: 2200,
      stock: 3,
      tenures: [3, 6, 12],
      icon: "🧊",
      description:
        "A spacious refrigerator for everyday household needs."
    },

    {
      id: "washer-001",
      name: "Fully Automatic Washing Machine",
      category: "Appliances",
      monthlyRent: 999,
      deposit: 1800,
      stock: 4,
      tenures: [3, 6, 12],
      icon: "🧺",
      description:
        "A convenient washing machine for hassle-free laundry."
    },

    {
      id: "tv-001",
      name: "Smart LED TV",
      category: "Appliances",
      monthlyRent: 799,
      deposit: 1500,
      stock: 6,
      tenures: [3, 6, 12],
      icon: "📺",
      description:
        "Enjoy your favorite entertainment on a smart LED TV."
    }

  ];


  /* ========================================================
     3. APPLICATION STATE
     ======================================================== */

  let products = safeArray(
    readStorage("rentnest_products", initialProducts)
  );

  let cart = safeArray(
    readStorage("rentnest_cart", [])
  );

  let orders = safeArray(
    readStorage("rentnest_orders", [])
  );

  let tickets = safeArray(
    readStorage("rentnest_tickets", [])
  );

  let rentalRequests = safeArray(
    readStorage("rentnest_requests", [])
  );

  let serviceAreas = safeArray(
    readStorage("rentnest_service_areas", [
      {
        id: "area-001",
        city: "Hyderabad",
        pinCodes: []
      }
    ])
  );

  // Demo account state only.
  // This is not real authentication.

  let currentUser = readStorage(
    "rentnest_current_user",
    null
  );

  let selectedProduct = null;


  /* STORAGE FUNCTIONS */

  const saveProducts = () =>
    saveStorage("rentnest_products", products);

  const saveCart = () =>
    saveStorage("rentnest_cart", cart);

  const saveOrders = () =>
    saveStorage("rentnest_orders", orders);

  const saveTickets = () =>
    saveStorage("rentnest_tickets", tickets);

  const saveRequests = () =>
    saveStorage("rentnest_requests", rentalRequests);


  /* USER FUNCTIONS */

  const getProduct = (id) =>
    products.find((product) => product.id === id);

  const currentEmail = () =>
    currentUser?.email || null;

  const userOrders = () =>
    orders.filter(
      (order) => order.email === currentEmail()
    );

  const activeOrders = () =>
    userOrders().filter(
      (order) => order.status === "Active"
    );


  /* AVAILABLE STOCK */

  const availableStock = (productId) => {

    const product = getProduct(productId);

    if (!product) return 0;

    const reserved = orders
      .filter((order) =>
        ["Active", "Pending"].includes(order.status)
      )
      .flatMap((order) => order.items || [])
      .filter((item) => item.productId === productId)
      .reduce(
        (total, item) => total + item.quantity,
        0
      );

    return Math.max(0, product.stock - reserved);
  };


  /* ========================================================
     4. PAGE NAVIGATION
     ======================================================== */

  const pages = $$(".page-view");

  const showPage = (pageName) => {

    const requested = pages.find(
      (page) => page.dataset.page === pageName
    );

    const target =
      requested ||
      pages.find(
        (page) => page.dataset.page === "not-found"
      );

    if (!target) return;

    pages.forEach((page) => {
      page.hidden = page !== target;
    });

    $$(".nav-link").forEach((link) => {

      if (link.dataset.view === target.dataset.page) {
        link.setAttribute("aria-current", "page");
      } else {
        link.removeAttribute("aria-current");
      }

    });

    const navigation = $("#primary-navigation");
    const menuButton = $("#menu-toggle");

    navigation?.classList.remove("is-open");

    menuButton?.setAttribute(
      "aria-expanded",
      "false"
    );

    if (target.dataset.page === "cart") {
      renderCart();
    }

    if (target.dataset.page === "checkout") {
      renderCheckout();
    }

    if (target.dataset.page === "dashboard") {
      renderDashboard();
    }

    if (target.dataset.page === "history") {
      renderHistory();
    }

    if (target.dataset.page === "maintenance") {
      populateRentalSelectors();
    }

    if (target.dataset.page === "returns") {
      populateRentalSelectors();
    }

    if (target.dataset.page === "admin") {
      renderAdmin();
    }

    window.scrollTo({
      top: 0,
      behavior: "auto"
    });

  };


  const navigate = (pageName) => {

    const hash = `#${pageName}`;

    if (location.hash === hash) {
      showPage(pageName);
    } else {
      location.hash = hash;
    }

  };


  window.addEventListener("hashchange", () => {

    const pageName = location.hash.slice(1) || "home";

    showPage(pageName);

  });


  document.addEventListener("click", (event) => {

    const categoryLink = event.target.closest(
      "[data-view='products'][data-category]"
    );

    if (categoryLink) {

      const category = categoryLink.dataset.category;

      const categoryInput = $(
        `select[name="category"]`
      );

      if (categoryInput) {
        categoryInput.value = category;
      }

      filterProducts();

    }


    const detailButton = event.target.closest(
      "[data-product-detail]"
    );

    if (detailButton) {
      openProductDetails(
        detailButton.dataset.productDetail
      );
    }

  });


  /* ========================================================
     5. MOBILE MENU
     ======================================================== */

  $("#menu-toggle")?.addEventListener("click", () => {

    const navigation = $("#primary-navigation");
    const button = $("#menu-toggle");

    if (!navigation || !button) return;

    const isOpen =
      navigation.classList.toggle("is-open");

    button.setAttribute(
      "aria-expanded",
      String(isOpen)
    );

  });


  /* ========================================================
     6. PRODUCT CARD GENERATION
     ======================================================== */

  const createProductCard = (product) => {

    const card = createElement(
      "article",
      "product-card"
    );

    card.dataset.productId = product.id;
    card.dataset.category = product.category;
    card.dataset.price = product.monthlyRent;

    const image = createElement(
      "div",
      "product-image"
    );

    appendText(
      image,
      "span",
      "",
      product.icon || "📦"
    );

    const info = createElement(
      "div",
      "product-info"
    );

    appendText(
      info,
      "span",
      "product-category",
      product.category
    );

    appendText(
      info,
      "h3",
      "",
      product.name
    );

    const price = appendText(
      info,
      "p",
      "product-price",
      money(product.monthlyRent)
    );

    appendText(
      price,
      "span",
      "",
      " / month"
    );

    appendText(
      info,
      "p",
      "",
      `Refundable deposit: ${money(product.deposit)}`
    );

    const button = appendText(
      info,
      "button",
      "button button-primary",
      "View details"
    );

    button.type = "button";

    button.dataset.productDetail = product.id;

    card.append(image, info);

    return card;

  };


  const renderProducts = () => {

    const grid = $("#product-grid");

    if (!grid) return;

    grid.replaceChildren();

    products.forEach((product) => {
      grid.appendChild(
        createProductCard(product)
      );
    });

    filterProducts();

    renderFeaturedProducts();

  };


  const renderFeaturedProducts = () => {

    const container = $("#featured-products");

    if (!container) return;

    container.replaceChildren();

    products.slice(0, 3).forEach((product) => {

      container.appendChild(
        createProductCard(product)
      );

    });

    if (products.length === 0) {

      emptyMessage(
        container,
        "No featured products available."
      );

    }

  };


  /* ========================================================
     7. SEARCH, FILTERS, AND SORTING
     ======================================================== */

  const filterProducts = () => {

    const search =
      $("#product-search")?.value.trim().toLowerCase() || "";

    const category =
      $('select[name="category"]')?.value ||
      $('input[name="category"]:checked')?.value ||
      "all";

    const maxRentValue =
      $("#max-rent")?.value.trim() || "";

    const maxRent =
      maxRentValue === ""
        ? Infinity
        : Math.max(0, Number(maxRentValue));

    const sort =
      $("#sort-products")?.value || "featured";


    let filtered = products.filter((product) => {

      const matchesSearch =
        product.name.toLowerCase().includes(search) ||
        product.category.toLowerCase().includes(search);

      const matchesCategory =
        category === "all" ||
        product.category === category;

      const matchesPrice =
        product.monthlyRent <= maxRent;

      return (
        matchesSearch &&
        matchesCategory &&
        matchesPrice
      );

    });


    if (sort === "price-low") {

      filtered.sort(
        (a, b) => a.monthlyRent - b.monthlyRent
      );

    }

    if (sort === "price-high") {

      filtered.sort(
        (a, b) => b.monthlyRent - a.monthlyRent
      );

    }

    if (sort === "name") {

      filtered.sort((a, b) =>
        a.name.localeCompare(b.name)
      );

    }


    const grid = $("#product-grid");

    if (!grid) return;

    grid.replaceChildren();

    filtered.forEach((product) => {

      grid.appendChild(
        createProductCard(product)
      );

    });


    const count = $("#results-count");

    if (count) {

      count.textContent =
        `${filtered.length} product(s) found`;

    }


    const empty = $("#empty-products");

    if (empty) {
      empty.hidden = filtered.length !== 0;
    }

  };


  $("#product-search")?.addEventListener(
    "input",
    filterProducts
  );

  $("#max-rent")?.addEventListener(
    "input",
    filterProducts
  );

  $("#sort-products")?.addEventListener(
    "change",
    filterProducts
  );


  $$('input[name="category"], select[name="category"]')
    .forEach((input) => {

      input.addEventListener(
        "change",
        filterProducts
      );

    });


  $("#filter-form")?.addEventListener(
    "reset",
    () => {
      setTimeout(filterProducts, 0);
    }
  );


  /* ========================================================
     8. PRODUCT DETAILS
     ======================================================== */

  const openProductDetails = (productId) => {

    const product = getProduct(productId);

    if (!product) {
      showToast("Product not found.");
      return;
    }

    selectedProduct = product;

    $("#selected-product-id").value = product.id;

    $("#detail-title").textContent = product.name;

    $("#detail-category").textContent =
      product.category;

    $("#detail-description").textContent =
      product.description || "";

    $("#detail-rent").textContent =
      money(product.monthlyRent);

    $("#detail-deposit").textContent =
      money(product.deposit);

    $("#detail-image").textContent =
      product.icon || "📦";


    const tenureSelect = $("#rental-tenure");

    tenureSelect.replaceChildren();

    product.tenures.forEach((months) => {

      const option = document.createElement("option");

      option.value = months;

      option.textContent = `${months} months`;

      tenureSelect.appendChild(option);

    });


    $("#rental-quantity").value = 1;

    const stock = availableStock(product.id);

    $("#detail-availability").textContent =
      stock > 0
        ? `${stock} unit(s) currently available in demo inventory`
        : "Currently unavailable";


    $("#add-to-cart-form button[type='submit']").disabled =
      stock <= 0;

    navigate("product-details");

  };


  /* ========================================================
     9. ADD TO CART
     ======================================================== */

  $("#add-to-cart-form")?.addEventListener(
    "submit",
    (event) => {

      event.preventDefault();

      if (!selectedProduct) {

        showToast("Please select a product.");

        return;

      }

      const quantity = Number(
        $("#rental-quantity").value
      );

      const tenure = Number(
        $("#rental-tenure").value
      );


      if (
        !Number.isInteger(quantity) ||
        quantity < 1 ||
        quantity > 10
      ) {

        showToast(
          "Choose a quantity between 1 and 10."
        );

        return;

      }


      if (!selectedProduct.tenures.includes(tenure)) {

        showToast("Invalid rental tenure.");

        return;

      }


      const existing = cart.find(
        (item) =>
          item.productId === selectedProduct.id &&
          item.tenure === tenure
      );


      const totalInCart = cart
        .filter(
          (item) =>
            item.productId === selectedProduct.id
        )
        .reduce(
          (total, item) => total + item.quantity,
          0
        );


      if (
        totalInCart + quantity >
        availableStock(selectedProduct.id)
      ) {

        showToast(
          "Requested quantity exceeds availability."
        );

        return;

      }


      if (existing) {

        existing.quantity += quantity;

      } else {

        cart.push({
          id: generateId("cart"),
          productId: selectedProduct.id,
          tenure,
          quantity
        });

      }


      saveCart();

      updateCartCount();

      showToast("Product added to your cart!");

      navigate("cart");

    }
  );


  /* ========================================================
     10. CART CALCULATIONS
     ======================================================== */

  const cartTotals = () => {

    let monthly = 0;
    let deposit = 0;

    cart.forEach((item) => {

      const product = getProduct(item.productId);

      if (!product) return;

      monthly +=
        product.monthlyRent * item.quantity;

      deposit +=
        product.deposit * item.quantity;

    });


    return {
      monthly,
      deposit,
      estimated: monthly + deposit
    };

  };


  const updateCartCount = () => {

    const count = cart.reduce(
      (total, item) => total + item.quantity,
      0
    );

    const element = $("#cart-count");

    if (element) {
      element.textContent = count;
    }

  };


  const renderCart = () => {

    const container = $("#cart-items");

    if (!container) return;

    container.replaceChildren();


    if (cart.length === 0) {

      emptyMessage(
        container,
        "Your cart is empty. Pick something you love."
      );

    }


    cart.forEach((item) => {

      const product = getProduct(item.productId);

      if (!product) return;

      const card = createElement(
        "article",
        "form-card cart-item"
      );

      appendText(
        card,
        "h3",
        "",
        product.name
      );

      appendText(
        card,
        "p",
        "",
        `${money(product.monthlyRent)} / month`
      );

      appendText(
        card,
        "p",
        "",
        `Tenure: ${item.tenure} months`
      );

      appendText(
        card,
        "p",
        "",
        `Quantity: ${item.quantity}`
      );

      appendText(
        card,
        "p",
        "",
        `Deposit: ${money(
          product.deposit * item.quantity
        )}`
      );


      const removeButton = appendText(
        card,
        "button",
        "button button-secondary",
        "Remove"
      );

      removeButton.type = "button";

      removeButton.addEventListener("click", () => {

        cart = cart.filter(
          (cartItem) => cartItem.id !== item.id
        );

        saveCart();

        updateCartCount();

        renderCart();

      });


      container.appendChild(card);

    });


    const totals = cartTotals();

    $("#cart-monthly-total").textContent =
      money(totals.monthly);

    $("#cart-deposit-total").textContent =
      money(totals.deposit);

    $("#cart-estimated-total").textContent =
      money(totals.estimated);


    const checkoutLink = $("#checkout-link");

    if (checkoutLink) {

      checkoutLink.style.pointerEvents =
        cart.length ? "auto" : "none";

      checkoutLink.style.opacity =
        cart.length ? "1" : "0.5";

      checkoutLink.setAttribute(
        "aria-disabled",
        String(cart.length === 0)
      );

    }

  };


  /* ========================================================
     11. CHECKOUT
     ======================================================== */

  const renderCheckout = () => {

    const container = $("#checkout-items");

    if (!container) return;

    container.replaceChildren();


    cart.forEach((item) => {

      const product = getProduct(item.productId);

      if (!product) return;

      appendText(
        container,
        "p",
        "",
        `${product.name} × ${item.quantity} (${item.tenure} months)`
      );

    });


    const totals = cartTotals();

    $("#checkout-monthly-total").textContent =
      money(totals.monthly);

    $("#checkout-deposit-total").textContent =
      money(totals.deposit);


    const dateInput = $("#delivery-date");

    if (dateInput) {
      dateInput.min = today();
    }

  };


  $("#checkout-form")?.addEventListener(
    "submit",
    (event) => {

      event.preventDefault();


      if (!currentUser) {

        showMessage(
          "#checkout-message",
          "Please register or log in before placing an order."
        );

        return;

      }


      if (cart.length === 0) {

        showMessage(
          "#checkout-message",
          "Your cart is empty."
        );

        return;

      }


      const form = event.currentTarget;

      if (!form.reportValidity()) return;


      const data = new FormData(form);


      if (data.get("deliveryDate") < today()) {

        showMessage(
          "#checkout-message",
          "Please choose a future delivery date."
        );

        return;

      }


      const city = String(
        data.get("city") || ""
      ).trim();

      const pinCode = String(
        data.get("pinCode") || ""
      ).trim();


      const area = serviceAreas.find(
        (item) =>
          item.city.toLowerCase() ===
          city.toLowerCase()
      );


      if (
        !area ||
        (
          area.pinCodes.length > 0 &&
          !area.pinCodes.includes(pinCode)
        )
      ) {

        showMessage(
          "#checkout-message",
          "Delivery is not available for this location."
        );

        return;

      }


      for (const item of cart) {

        if (
          item.quantity >
          availableStock(item.productId)
        ) {

          showMessage(
            "#checkout-message",
            "Some products are no longer available in the requested quantity."
          );

          return;

        }

      }


      const totals = cartTotals();


      const order = {

        id: generateId("RN"),

        userId: currentUser.id,

        email: currentUser.email,

        customerName: String(
          data.get("fullName")
        ),

        phone: String(
          data.get("phone")
        ),

        address: String(
          data.get("address")
        ),

        city,

        pinCode,

        deliveryDate: String(
          data.get("deliveryDate")
        ),

        deliverySlot: String(
          data.get("deliverySlot")
        ),

        notes: String(
          data.get("notes") || ""
        ),

        items: cart.map((item) => ({ ...item })),

        monthlyTotal: totals.monthly,

        depositTotal: totals.deposit,

        status: "Pending",

        createdAt: new Date().toISOString()

      };


      orders.push(order);

      if (!saveOrders()) {

        orders.pop();

        return;

      }


      cart = [];

      saveCart();

      updateCartCount();

      form.reset();

      showToast(
        `Demo rental request ${order.id} recorded.`
      );

      navigate("history");

    }
  );


  /* ========================================================
     12. DEMO ACCOUNT REGISTRATION
     ======================================================== */

  /*
    IMPORTANT:

    Passwords are NOT stored in localStorage.

    This frontend demo does not authenticate users.

    A real backend must verify credentials securely.
  */


  $("#register-form")?.addEventListener(
    "submit",
    (event) => {

      event.preventDefault();

      const form = event.currentTarget;

      if (!form.reportValidity()) return;

      const data = new FormData(form);


      const password = String(
        data.get("password") || ""
      );

      const confirmation = String(
        data.get("confirmPassword") || ""
      );


      if (password !== confirmation) {

        showMessage(
          "#register-message",
          "Passwords do not match."
        );

        return;

      }


      const name = String(
        data.get("name") || ""
      ).trim();

      const email = String(
        data.get("email") || ""
      ).trim().toLowerCase();


      const users = safeArray(
        readStorage("rentnest_demo_users", [])
      );


      if (users.some((user) => user.email === email)) {

        showMessage(
          "#register-message",
          "This demo email is already registered."
        );

        return;

      }


      const user = {

        id: generateId("user"),

        name,

        email,

        phone: String(
          data.get("phone") || ""
        ),

        role: "customer"

      };


      users.push(user);

      if (!saveStorage("rentnest_demo_users", users)) {
        return;
      }


      currentUser = user;

      saveStorage(
        "rentnest_current_user",
        user
      );

      updateAccountLink();

      form.reset();

      showToast("Demo account created successfully!");

      navigate("dashboard");

    }
  );


  /* ========================================================
     13. DEMO LOGIN
     ======================================================== */

  $("#login-form")?.addEventListener(
    "submit",
    (event) => {

      event.preventDefault();

      const form = event.currentTarget;

      if (!form.reportValidity()) return;


      const email = String(
        $("#login-email").value
      ).trim().toLowerCase();


      const users = safeArray(
        readStorage("rentnest_demo_users", [])
      );


      const user = users.find(
        (item) => item.email === email
      );


      if (!user) {

        showMessage(
          "#login-message",
          "Demo account not found. Please register first."
        );

        return;

      }


      /*
        No password validation is performed here.

        This is only a local demo profile switch.

        Never use it as production authentication.
      */


      currentUser = user;

      saveStorage(
        "rentnest_current_user",
        user
      );

      updateAccountLink();

      form.reset();

      showToast(`Welcome back, ${user.name}!`);

      navigate("dashboard");

    }
  );


  const updateAccountLink = () => {

    const link = $("#account-link");

    if (!link) return;


    if (currentUser) {

      link.textContent = "My Account";

      link.href = "#dashboard";

      link.dataset.view = "dashboard";

    } else {

      link.textContent = "Log in";

      link.href = "#login";

      link.dataset.view = "login";

    }

  };


  /* ========================================================
     14. CUSTOMER DASHBOARD
     ======================================================== */

  const renderDashboard = () => {

    const active = activeOrders();


    $("#active-rental-count").textContent =
      active.length;


    const monthlyRent = active.reduce(
      (total, order) =>
        total + order.monthlyTotal,
      0
    );


    $("#account-monthly-rent").textContent =
      money(monthlyRent);


    const openTickets = tickets.filter(
      (ticket) =>
        ticket.email === currentEmail() &&
        ticket.status !== "Resolved"
    );


    $("#open-support-count").textContent =
      openTickets.length;


    const container = $("#active-rentals-list");

    container.replaceChildren();


    if (!currentUser) {

      emptyMessage(
        container,
        "Please log in to view your rentals."
      );

      return;

    }


    if (active.length === 0) {

      emptyMessage(
        container,
        "No active rentals yet."
      );

      return;

    }


    active.forEach((order) => {

      const card = createElement(
        "article",
        "form-card"
      );


      appendText(
        card,
        "h3",
        "",
        `Rental ${order.id}`
      );


      appendText(
        card,
        "p",
        "",
        `Products: ${order.items.length}`
      );


      appendText(
        card,
        "p",
        "",
        `Monthly rent: ${money(order.monthlyTotal)}`
      );


      appendText(
        card,
        "p",
        "",
        `Status: ${order.status}`
      );


      container.appendChild(card);

    });

  };


  /* ========================================================
     15. RENTAL HISTORY
     ======================================================== */

  const renderHistory = () => {

    const tbody = $("#rental-history-body");

    if (!tbody) return;

    tbody.replaceChildren();


    const history = userOrders();


    if (history.length === 0) {

      const row = tbody.insertRow();

      const cell = row.insertCell();

      cell.colSpan = 5;

      cell.textContent = "No orders to display.";

      return;

    }


    history.forEach((order) => {

      const row = tbody.insertRow();


      const names = order.items.map((item) => {

        return getProduct(item.productId)?.name ||
          "Unavailable product";

      });


      [
        order.id,
        names.join(", "),
        order.deliveryDate,
        order.status,
        money(order.monthlyTotal)
      ].forEach((value) => {

        const cell = row.insertCell();

        cell.textContent = value;

      });

    });

  };


  /* ========================================================
     16. RENTAL SELECTORS
     ======================================================== */

  const populateRentalSelectors = () => {

    const selectors = [
      $("#maintenance-rental"),
      $("#return-rental")
    ];


    selectors.forEach((select) => {

      if (!select) return;

      select.replaceChildren();


      const placeholder =
        document.createElement("option");

      placeholder.value = "";

      placeholder.textContent =
        "Select an active rental";

      select.appendChild(placeholder);


      activeOrders().forEach((order) => {

        const option =
          document.createElement("option");

        option.value = order.id;

        option.textContent = order.id;

        select.appendChild(option);

      });

    });

  };


  /* ========================================================
     17. MAINTENANCE REQUESTS
     ======================================================== */

  $("#maintenance-form")?.addEventListener(
    "submit",
    (event) => {

      event.preventDefault();


      if (!currentUser) {

        showMessage(
          "#maintenance-message",
          "Please log in first."
        );

        return;

      }


      const form = event.currentTarget;

      if (!form.reportValidity()) return;


      const data = new FormData(form);


      const rentalId = String(
        data.get("rentalId") || ""
      );


      if (
        !activeOrders().some(
          (order) => order.id === rentalId
        )
      ) {

        showMessage(
          "#maintenance-message",
          "Please select a valid active rental."
        );

        return;

      }


      const ticket = {

        id: generateId("TICKET"),

        rentalId,

        email: currentEmail(),

        issueType: String(
          data.get("issueType")
        ),

        description: String(
          data.get("description")
        ),

        phone: String(
          data.get("phone")
        ),

        status: "Open",

        createdAt: new Date().toISOString()

      };


      tickets.push(ticket);

      if (!saveTickets()) {

        tickets.pop();

        return;

      }


      form.reset();

      showMessage(
        "#maintenance-message",
        "Your demo maintenance request has been recorded."
      );

      showToast("Maintenance request submitted!");

    }
  );


  /* ========================================================
     18. RETURNS AND EXTENSIONS
     ======================================================== */

  $("#returns-form")?.addEventListener(
    "submit",
    (event) => {

      event.preventDefault();


      if (!currentUser) {

        showMessage(
          "#returns-message",
          "Please log in first."
        );

        return;

      }


      const form = event.currentTarget;

      if (!form.reportValidity()) return;


      const data = new FormData(form);


      const rentalId = String(
        data.get("rentalId") || ""
      );


      const preferredDate = String(
        data.get("preferredDate") || ""
      );


      if (preferredDate < today()) {

        showMessage(
          "#returns-message",
          "Please choose today or a future date."
        );

        return;

      }


      if (
        !activeOrders().some(
          (order) => order.id === rentalId
        )
      ) {

        showMessage(
          "#returns-message",
          "Please select a valid active rental."
        );

        return;

      }


      const request = {

        id: generateId("REQ"),

        rentalId,

        email: currentEmail(),

        type: String(
          data.get("requestType")
        ),

        preferredDate,

        notes: String(
          data.get("notes") || ""
        ),

        status: "Pending",

        createdAt: new Date().toISOString()

      };


      rentalRequests.push(request);

      if (!saveRequests()) {

        rentalRequests.pop();

        return;

      }


      form.reset();

      showMessage(
        "#returns-message",
        "Your demo request has been recorded."
      );

      showToast("Rental request submitted!");

    }
  );


  /* ========================================================
     19. CONTACT FORM
     ======================================================== */

  $("#contact-form")?.addEventListener(
    "submit",
    (event) => {

      event.preventDefault();

      const form = event.currentTarget;

      if (!form.reportValidity()) return;


      const data = new FormData(form);


      const messages = safeArray(
        readStorage("rentnest_messages", [])
      );


      messages.push({

        id: generateId("MSG"),

        name: String(
          data.get("name")
        ),

        email: String(
          data.get("email")
        ),

        subject: String(
          data.get("subject")
        ),

        message: String(
          data.get("message")
        ),

        createdAt: new Date().toISOString()

      });


      if (!saveStorage("rentnest_messages", messages)) {
        return;
      }


      form.reset();

      showMessage(
        "#contact-message",
        "Your demo message has been saved locally."
      );

    }
  );


  /* ========================================================
     20. CITY SELECTION
     ======================================================== */

  const cityDialog = $("#city-dialog");


  $("#location-button")?.addEventListener(
    "click",
    () => {

      if (cityDialog?.showModal) {
        cityDialog.showModal();
      }

    }
  );


  $("#close-city-dialog")?.addEventListener(
    "click",
    () => {

      cityDialog?.close();

    }
  );


  $("#city-form")?.addEventListener(
    "submit",
    (event) => {

      const city = $("#city-select")?.value;

      if (city) {

        $("#selected-city").textContent = city;

        const deliveryCity = $("#delivery-city");

        if (deliveryCity) {
          deliveryCity.value = city;
        }

      }

    }
  );


  const renderCityOptions = () => {

    const select = $("#city-select");

    if (!select) return;

    select.replaceChildren();


    serviceAreas.forEach((area) => {

      const option =
        document.createElement("option");

      option.value = area.city;

      option.textContent = area.city;

      select.appendChild(option);

    });

  };


  /* ========================================================
     21. ADMIN NAVIGATION
     ======================================================== */

  const showAdminSection = (sectionName) => {

    const panels = $$(".admin-panel");

    panels.forEach((panel) => {

      panel.hidden =
        panel.id !== `admin-${sectionName}`;

    });

  };


  $$("[data-admin-section]").forEach((link) => {

    link.addEventListener("click", (event) => {

      event.preventDefault();

      const section = link.dataset.adminSection;

      showAdminSection(section);

    });

  });


  /* ========================================================
     22. ADMIN DASHBOARD
     ======================================================== */

  const renderAdmin = () => {

    const active = orders.filter(
      (order) => order.status === "Active"
    );


    const mrr = active.reduce(
      (total, order) =>
        total + order.monthlyTotal,
      0
    );


    $("#admin-active-rentals").textContent =
      active.length;


    $("#admin-mrr").textContent =
      money(mrr);


    $("#admin-available-products").textContent =
      products.filter(
        (product) => availableStock(product.id) > 0
      ).length;


    $("#admin-open-tickets").textContent =
      tickets.filter(
        (ticket) => ticket.status !== "Resolved"
      ).length;


    renderAdminInventory();

    renderAdminOrders();

    renderAdminDeliveries();

    renderAdminUsers();

    renderAdminTickets();

    renderAdminReports();

    renderServiceAreas();

  };


  /* ========================================================
     23. ADMIN INVENTORY
     ======================================================== */

  const renderAdminInventory = () => {

    const tbody = $("#admin-product-list");

    if (!tbody) return;

    tbody.replaceChildren();


    products.forEach((product) => {

      const row = tbody.insertRow();


      [
        product.name,
        product.category,
        money(product.monthlyRent),
        availableStock(product.id)
      ].forEach((value) => {

        row.insertCell().textContent = value;

      });


      const actionCell = row.insertCell();


      const edit = createElement(
        "button",
        "button button-secondary",
        "Edit"
      );

      edit.type = "button";


      edit.addEventListener("click", () => {

        $("#admin-product-id").value =
          product.id;

        $("#admin-product-name").value =
          product.name;

        $("#admin-product-category").value =
          product.category;

        $("#admin-product-price").value =
          product.monthlyRent;

        $("#admin-product-deposit").value =
          product.deposit;

        $("#admin-product-stock").value =
          product.stock;

        $("#admin-product-tenures").value =
          product.tenures.join(",");

        $("#admin-product-description").value =
          product.description || "";


        $("#admin-product-form").scrollIntoView({
          behavior: "smooth"
        });

      });


      actionCell.appendChild(edit);

    });

  };


  $("#admin-product-form")?.addEventListener(
    "submit",
    (event) => {

      event.preventDefault();

      const form = event.currentTarget;

      if (!form.reportValidity()) return;


      const data = new FormData(form);


      const id = String(
        data.get("id") || ""
      );


      const name = String(
        data.get("name") || ""
      ).trim();


      const monthlyRent = Number(
        data.get("monthlyRent")
      );


      const deposit = Number(
        data.get("deposit")
      );


      const stock = Number(
        data.get("stock")
      );


      const tenures = String(
        data.get("tenures") || ""
      )
        .split(",")
        .map(Number);


      if (
        !name ||
        !Number.isFinite(monthlyRent) ||
        monthlyRent < 0 ||
        !Number.isFinite(deposit) ||
        deposit < 0 ||
        !Number.isInteger(stock) ||
        stock < 0 ||
        tenures.length === 0 ||
        tenures.some(
          (value) =>
            !Number.isInteger(value) || value <= 0
        )
      ) {

        showMessage(
          "#admin-product-message",
          "Please enter valid product details."
        );

        return;

      }


      const existing = getProduct(id);


      const product = {

        id: existing?.id || generateId("product"),

        name,

        category: String(
          data.get("category")
        ),

        monthlyRent,

        deposit,

        stock,

        tenures: [...new Set(tenures)],

        icon:
          existing?.icon ||
          (data.get("category") === "Furniture"
            ? "🛋️"
            : "📦"),

        description: String(
          data.get("description") || ""
        )

      };


      if (existing) {

        products = products.map((item) =>
          item.id === existing.id ? product : item
        );

      } else {

        products.push(product);

      }


      saveProducts();

      form.reset();

      $("#admin-product-id").value = "";

      renderProducts();

      renderAdmin();


      showMessage(
        "#admin-product-message",
        "Product saved in demo inventory."
      );

    }
  );


  /* ========================================================
     24. ADMIN ORDERS
     ======================================================== */

  const renderAdminOrders = () => {

    const tbody = $("#admin-orders-list");

    if (!tbody) return;

    tbody.replaceChildren();


    if (orders.length === 0) {

      const row = tbody.insertRow();

      const cell = row.insertCell();

      cell.colSpan = 5;

      cell.textContent = "No orders loaded.";

      return;

    }


    orders.forEach((order) => {

      const row = tbody.insertRow();


      [
        order.id,
        order.customerName,
        order.items.length,
        order.status
      ].forEach((value) => {

        row.insertCell().textContent = value;

      });


      const actionCell = row.insertCell();

      const select = document.createElement("select");


      [
        "Pending",
        "Active",
        "Completed",
        "Cancelled"
      ].forEach((status) => {

        const option =
          document.createElement("option");

        option.value = status;

        option.textContent = status;

        option.selected = order.status === status;

        select.appendChild(option);

      });


      select.addEventListener("change", () => {

        order.status = select.value;

        saveOrders();

        renderAdmin();

        showToast("Demo order status updated.");

      });


      actionCell.appendChild(select);

    });

  };


  /* ========================================================
     25. ADMIN DELIVERIES
     ======================================================== */

  const renderAdminDeliveries = () => {

    const container = $("#admin-schedule-list");

    if (!container) return;

    container.replaceChildren();


    const scheduled = orders.filter(
      (order) =>
        !["Completed", "Cancelled"].includes(
          order.status
        )
    );


    if (scheduled.length === 0) {

      emptyMessage(
        container,
        "No scheduled deliveries loaded."
      );

      return;

    }


    scheduled.forEach((order) => {

      const card = createElement(
        "article",
        "form-card"
      );


      appendText(
        card,
        "h3",
        "",
        order.id
      );


      appendText(
        card,
        "p",
        "",
        `Customer: ${order.customerName}`
      );


      appendText(
        card,
        "p",
        "",
        `Delivery: ${order.deliveryDate}`
      );


      appendText(
        card,
        "p",
        "",
        `Location: ${order.city}, ${order.pinCode}`
      );


      container.appendChild(card);

    });

  };


  /* ========================================================
     26. ADMIN USERS
     ======================================================== */

  const renderAdminUsers = () => {

    const container = $("#admin-users-list");

    if (!container) return;

    container.replaceChildren();


    const users = safeArray(
      readStorage("rentnest_demo_users", [])
    );


    if (users.length === 0) {

      emptyMessage(
        container,
        "No users loaded."
      );

      return;

    }


    users.forEach((user) => {

      const card = createElement(
        "article",
        "form-card"
      );


      appendText(
        card,
        "h3",
        "",
        user.name
      );

      appendText(
        card,
        "p",
        "",
        user.email
      );

      appendText(
        card,
        "p",
        "",
        user.phone
      );


      container.appendChild(card);

    });

  };


  /* ========================================================
     27. ADMIN MAINTENANCE
     ======================================================== */

  const renderAdminTickets = () => {

    const container = $("#admin-tickets-list");

    if (!container) return;

    container.replaceChildren();


    if (tickets.length === 0) {

      emptyMessage(
        container,
        "No tickets loaded."
      );

      return;

    }


    tickets.forEach((ticket) => {

      const card = createElement(
        "article",
        "form-card"
      );


      appendText(
        card,
        "h3",
        "",
        ticket.id
      );


      appendText(
        card,
        "p",
        "",
        ticket.description
      );


      appendText(
        card,
        "p",
        "",
        `Rental: ${ticket.rentalId}`
      );


      const select = document.createElement("select");


      ["Open", "In Progress", "Resolved"].forEach(
        (status) => {

          const option =
            document.createElement("option");

          option.value = status;

          option.textContent = status;

          option.selected = ticket.status === status;

          select.appendChild(option);

        }
      );


      select.addEventListener("change", () => {

        ticket.status = select.value;

        if (ticket.status === "Resolved") {

          ticket.resolvedAt =
            new Date().toISOString();

        }

        saveTickets();

        renderAdmin();

      });


      card.appendChild(select);

      container.appendChild(card);

    });

  };


  /* ========================================================
     28. ADMIN REPORTS
     ======================================================== */

  const renderAdminReports = () => {

    const totalStock = products.reduce(
      (total, product) =>
        total + product.stock,
      0
    );


    const rentedUnits = orders
      .filter(
        (order) => order.status === "Active"
      )
      .flatMap((order) => order.items)
      .reduce(
        (total, item) => total + item.quantity,
        0
      );


    const utilization =
      totalStock > 0
        ? ((rentedUnits / totalStock) * 100).toFixed(1)
        : "0.0";


    $("#admin-utilization").textContent =
      `${utilization}%`;


    const customerOrders = {};


    orders.forEach((order) => {

      customerOrders[order.email] =
        (customerOrders[order.email] || 0) + 1;

    });


    const customerCount =
      Object.keys(customerOrders).length;


    const repeatCustomers =
      Object.values(customerOrders).filter(
        (count) => count > 1
      ).length;


    const repeatRate =
      customerCount > 0
        ? (
            (repeatCustomers / customerCount) * 100
          ).toFixed(1)
        : "0.0";


    // This is a demo estimate, not a true retention metric.

    $("#admin-retention").textContent =
      `${repeatRate}%`;


    const resolved = tickets.filter(
      (ticket) =>
        ticket.status === "Resolved" &&
        ticket.resolvedAt
    );


    if (resolved.length === 0) {

      $("#admin-resolution-time").textContent = "—";

    } else {

      const totalHours = resolved.reduce(
        (total, ticket) => {

          const start = new Date(ticket.createdAt);

          const end = new Date(ticket.resolvedAt);

          return total +
            Math.max(0, (end - start) / 3600000);

        },
        0
      );


      $("#admin-resolution-time").textContent =
        `${(totalHours / resolved.length).toFixed(1)} hrs`;

    }

  };


  /* EXPORT REPORT AS CSV */

  $("#export-report")?.addEventListener(
    "click",
    () => {

      const rows = [

        ["Metric", "Value"],

        [
          "Total Products",
          products.length
        ],

        [
          "Total Orders",
          orders.length
        ],

        [
          "Active Rentals",
          orders.filter(
            (order) => order.status === "Active"
          ).length
        ],

        [
          "Open Maintenance Tickets",
          tickets.filter(
            (ticket) => ticket.status !== "Resolved"
          ).length
        ]

      ];


      const csv = rows
        .map((row) =>

          row.map((value) => {

            const text = String(value);

            return `"${text.replaceAll('"', '""')}"`;

          }).join(",")

        )
        .join("\r\n");


      const blob = new Blob(
        [csv],
        {
          type: "text/csv;charset=utf-8"
        }
      );


      const url = URL.createObjectURL(blob);

      const link = document.createElement("a");

      link.href = url;

      link.download = "rentnest-demo-report.csv";

      document.body.appendChild(link);

      link.click();

      link.remove();

      setTimeout(() => URL.revokeObjectURL(url), 1000);

    }
  );


  /* ========================================================
     29. SERVICE AREA MANAGEMENT
     ======================================================== */

  const renderServiceAreas = () => {

    const container = $("#admin-service-areas-list");

    if (!container) return;

    container.replaceChildren();


    serviceAreas.forEach((area) => {

      const card = createElement(
        "article",
        "form-card"
      );


      appendText(
        card,
        "h3",
        "",
        area.city
      );


      appendText(
        card,
        "p",
        "",
        area.pinCodes.length
          ? `PIN codes: ${area.pinCodes.join(", ")}`
          : "All PIN codes (demo)"
      );


      container.appendChild(card);

    });


    renderCityOptions();

  };


  $("#admin-service-area-form")?.addEventListener(
    "submit",
    (event) => {

      event.preventDefault();

      const form = event.currentTarget;

      if (!form.reportValidity()) return;


      const data = new FormData(form);


      const city = String(
        data.get("city") || ""
      ).trim();


      const pinCodes = String(
        data.get("pinCodes") || ""
      )
        .split(",")
        .map((code) => code.trim())
        .filter(Boolean);


      if (
        !city ||
        pinCodes.length === 0 ||
        pinCodes.some(
          (code) => !/^[0-9]{6}$/.test(code)
        )
      ) {

        showToast(
          "Enter valid six-digit PIN codes."
        );

        return;

      }


      const existing = serviceAreas.find(
        (area) =>
          area.city.toLowerCase() ===
          city.toLowerCase()
      );


      if (existing) {

        existing.pinCodes = [
          ...new Set([
            ...existing.pinCodes,
            ...pinCodes
          ])
        ];

      } else {

        serviceAreas.push({

          id: generateId("area"),

          city,

          pinCodes

        });

      }


      saveStorage(
        "rentnest_service_areas",
        serviceAreas
      );


      form.reset();

      renderServiceAreas();

      showToast("Service area saved!");

    }
  );


  /* ========================================================
     30. INITIALIZE APPLICATION
     ======================================================== */

  const initialize = () => {

    const yearElement = $("#current-year");

    if (yearElement) {

      yearElement.textContent =
        new Date().getFullYear();

    }


    const returnDate = $("#return-date");

    if (returnDate) {

      returnDate.min = today();

    }


    renderProducts();

    updateCartCount();

    updateAccountLink();

    renderCityOptions();


    const initialPage =
      location.hash.slice(1) || "home";

    showPage(initialPage);


    console.log(
      "RentNest frontend demo initialized successfully."
    );

  };


  initialize();

});