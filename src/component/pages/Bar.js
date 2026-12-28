import React, { useEffect, useState } from "react";
import axios from "axios";
import API_BASE_URL from "../../config";
import ClosingComment from "./ClosingComment";
import ClosingSubmit from "./ClosingSubmit";

function Bar() {

  const today = new Date().toISOString().split("T")[0];

  const [products, setProducts] = useState([]);
  const [selectedDate, setSelectedDate] = useState(today);
  const [loading, setLoading] = useState(false);

  const [totalSales, setTotalSales] = useState(0);
  const [totalProfit, setTotalProfit] = useState(0);
  const [totalStockValue, setTotalStockValue] = useState(0);

  const [lowStockProducts, setLowStockProducts] = useState([]);
  const [showLowStock, setShowLowStock] = useState(false);

  const [showExpenseModal, setShowExpenseModal] = useState(false);
  const [newExpense, setNewExpense] = useState({ name: "", amount: "" });

  const [drafts, setDrafts] = useState({});
  const [editRequests, setEditRequests] = useState([]);
  const [confirmItems, setConfirmItems] = useState(null);
  const [savingChanges, setSavingChanges] = useState(false);
  const [editReqModal, setEditReqModal] = useState(null);
  const [sendingRequest, setSendingRequest] = useState(false);

  const [stats, setStats] = useState({
    day: 0,
    week: 0,
    month: 0,
    year: 0,
  });

  const userStr = localStorage.getItem("user");
  const user = userStr ? JSON.parse(userStr) : null;
  const isSuperAdmin = user?.role === "SUPER_ADMIN";
  const isAdmin = isSuperAdmin || user?.role === "ADMIN";
  const isPastDate = selectedDate < today;

  const API_URL = `${API_BASE_URL}/bar`;

  /* =============================
     AUTH TOKEN HEADER
  ============================= */

  const token = localStorage.getItem("token");

  const authHeader = {
    headers: {
      Authorization: `Bearer ${token}`,
    },
  };

  /* =============================
     FETCH PRODUCTS
  ============================= */

  const fetchProducts = async (date) => {
    try {

      setLoading(true);

      const res = await axios.get(API_URL, {
        params: { date },
        ...authHeader,
      });

      const list = res.data.products || [];

      setProducts(list);

      const initialDrafts = {};
      list.forEach((p) => {
        initialDrafts[p.id] = {
          entree: String(p.entree ?? 0),
          sold: String(p.sold ?? 0),
        };
      });
      setDrafts(initialDrafts);

      let sales = 0;
      let profit = 0;
      let stockValue = 0;

      const lowProducts = [];

      list.forEach((p) => {

        const opening = Number(p.opening_stock || 0);
        const entree = Number(p.entree || 0);
        const sold = Number(p.sold || 0);

        const price = Number(p.price || 0);
        const cost = Number(p.initial_price || 0);

        const closing = opening + entree - sold;

        sales += sold * price;

        profit += sold * (price - cost);

        stockValue += closing * cost;

        if (closing < 5) {
          lowProducts.push({ ...p, closing_stock: closing });
        }

      });

      setTotalSales(sales);
      setTotalProfit(profit);
      setTotalStockValue(stockValue);
      setLowStockProducts(lowProducts);

    } catch (err) {

      console.error(err);
      setProducts([]);

    } finally {

      setLoading(false);

    }
  };

  /* =============================
     FETCH TIME PERIOD STATS
  ============================= */

  const fetchStats = async () => {
    try {
      const res = await axios.get(`${API_URL}/stats/timePeriods`, authHeader);
      setStats(res.data);
    } catch (err) {
      console.error("Failed to fetch stats:", err);
    }
  };

  const fetchEditRequests = async (date) => {
    try {
      const res = await axios.get(`${API_URL}/edit-requests`, {
        params: { date, status: "PENDING" },
        ...authHeader,
      });
      setEditRequests(Array.isArray(res.data) ? res.data : res.data?.requests || []);
    } catch {
      setEditRequests([]);
    }
  };

  /* =============================
     LOAD DATA
  ============================= */

  useEffect(() => {
    fetchProducts(selectedDate);
    fetchEditRequests(selectedDate);
    fetchStats();
  }, [selectedDate]);

  /* =============================
     CHANGE DATE
  ============================= */

  const changeDate = (days) => {

    const newDate = new Date(selectedDate);

    newDate.setDate(newDate.getDate() + days);

    const formatted = newDate.toISOString().split("T")[0];

    if (formatted > today) return;

    setSelectedDate(formatted);

  };

  /* =============================
     ADD DRINK
  ============================= */

  const handleAdd = async () => {

    const name = prompt("Product name");
    if (!name) return;

    const initial_price = Number(prompt("Cost price"));
    const price = Number(prompt("Selling price"));
    const opening_stock = Number(prompt("Opening stock"));

    try {

      await axios.post(
        API_URL,
        {
          name,
          initial_price,
          price,
          opening_stock,
          date: selectedDate,
        },
        authHeader
      );

      fetchProducts(selectedDate);

    } catch (err) {

      console.error(err);

    }
  };

  /* =============================
     ADD EXPENSE
  ============================= */

  const submitExpense = async () => {
    if (!newExpense.name || !newExpense.amount) return alert("Name and amount are required");
    try {
      await axios.post(`${API_BASE_URL}/expenses`, {
        date: selectedDate,
        expense_name: newExpense.name,
        amount: Number(newExpense.amount),
        category: "bar",
        is_profit: 0
      });
      setShowExpenseModal(false);
      setNewExpense({ name: "", amount: "" });
      alert("Expense added successfully!");
    } catch (err) {
      console.error(err);
      alert("Error adding expense");
    }
  };

  /* =============================
     UPDATE STOCK IN
  ============================= */

  const handleEntreeChange = async (p, value) => {
    if (!isAdmin && (isPastDate || p.is_locked)) {
      alert("This record is locked or from a past date and cannot be edited by staff.");
      return;
    }

    try {
      await axios.put(
        `${API_URL}/entree/${p.id}`,
        {
          entree: Number(value),
          date: selectedDate,
        },
        authHeader
      );
      fetchProducts(selectedDate);
    } catch (err) {
      console.error(err);
    }
  };

  /* =============================
     UPDATE SOLD
  ============================= */

  const handleSoldChange = async (p, value) => {
    if (!isAdmin && (isPastDate || p.sold_locked || p.is_locked)) {
      alert("This record is locked or from a past date and cannot be edited by staff.");
      return;
    }

    try {
      await axios.put(
        `${API_URL}/sold/${p.id}`,
        {
          sold: Number(value),
          date: selectedDate,
        },
        authHeader
      );
      fetchProducts(selectedDate);
    } catch (err) {
      console.error(err);
    }
  };

  /* =============================
     STAFF DRAFT, LOCK & EDIT REQUESTS
  ============================= */

  const isFieldLocked = (p, field) => {
    if (field === "entree") return Boolean(p.entree_locked ?? p.is_locked);
    return Boolean(p.sold_locked ?? p.is_locked);
  };

  const getPendingRequest = (productId, field) =>
    editRequests.find(
      (r) => Number(r.product_id) === Number(productId) && r.field === field && r.status === "PENDING"
    );

  const updateDraft = (productId, field, value) => {
    setDrafts((prev) => ({
      ...prev,
      [productId]: { ...(prev[productId] || {}), [field]: value },
    }));
  };

  const getRowChanges = (p) => {
    const d = drafts[p.id];
    if (!d) return { entreeChanged: false, soldChanged: false };
    const entreeLocked = isFieldLocked(p, "entree");
    const soldLocked = isFieldLocked(p, "sold");
    const entreeChanged =
      !entreeLocked && d.entree !== "" && Number(d.entree) !== Number(p.entree ?? 0);
    const soldChanged =
      !soldLocked && d.sold !== "" && Number(d.sold) !== Number(p.sold ?? 0);
    return { entreeChanged, soldChanged, entreeVal: Number(d.entree), soldVal: Number(d.sold) };
  };

  const dirtyItems = products
    .map((p) => ({ product: p, ...getRowChanges(p) }))
    .filter((item) => item.entreeChanged || item.soldChanged);

  const confirmAndSave = async () => {
    if (!confirmItems || confirmItems.length === 0) return;
    try {
      setSavingChanges(true);
      for (const item of confirmItems) {
        if (item.entreeChanged) {
          await axios.put(
            `${API_URL}/entree/${item.product.id}`,
            { entree: item.entreeVal, date: selectedDate, lock: true },
            authHeader
          );
        }
        if (item.soldChanged) {
          await axios.put(
            `${API_URL}/sold/${item.product.id}`,
            { sold: item.soldVal, date: selectedDate, lock: true },
            authHeader
          );
        }
      }
      setConfirmItems(null);
      await fetchProducts(selectedDate);
    } catch (err) {
      console.error(err);
      alert(err.response?.data?.message || "Failed to save changes");
    } finally {
      setSavingChanges(false);
    }
  };

  const submitEditRequest = async () => {
    if (!editReqModal) return;
    const { product, field, currentValue, newValue } = editReqModal;
    if (newValue === "" || Number(newValue) < 0 || Number.isNaN(Number(newValue))) {
      alert("Please enter a valid number.");
      return;
    }
    if (Number(newValue) === Number(currentValue)) {
      alert("New value must be different from the current value.");
      return;
    }
    try {
      setSendingRequest(true);
      await axios.post(
        `${API_URL}/edit-requests`,
        {
          product_id: product.id,
          date: selectedDate,
          field,
          old_value: Number(currentValue),
          new_value: Number(newValue),
        },
        authHeader
      );
      setEditReqModal(null);
      await fetchEditRequests(selectedDate);
      alert("Edit request sent to admin for approval.");
    } catch (err) {
      console.error(err);
      alert(err.response?.data?.message || "Failed to send edit request");
    } finally {
      setSendingRequest(false);
    }
  };

  /* =============================
     EDIT PRODUCT
  ============================= */

  const handleEdit = async (p) => {
    const name = prompt("Edit Drink Name:", p.name) || p.name;
    const initial_price = prompt("Edit Cost Price:", p.initial_price) || p.initial_price;
    const price = prompt("Edit Selling Price:", p.price) || p.price;
    const opening_stock = prompt("Edit Opening Stock:", p.opening_stock) || p.opening_stock;

    try {
      await axios.put(
        `${API_URL}/edit/${p.id}`,
        {
          name,
          initial_price: Number(initial_price),
          price: Number(price),
          opening_stock: Number(opening_stock),
          date: selectedDate,
        },
        authHeader
      );
      fetchProducts(selectedDate);
    } catch (err) {
      console.error(err);
      alert("Error editing product");
    }
  };

  /* =============================
     DELETE PRODUCT
  ============================= */

  const handleDelete = async (id) => {
    if (!window.confirm("Are you sure you want to delete this drink entirely?")) return;
    try {
      await axios.delete(`${API_URL}/${id}`, authHeader);
      fetchProducts(selectedDate);
    } catch (err) {
      console.error(err);
      alert("Error deleting product");
    }
  };

  /* =============================
     FORMAT NUMBERS
  ============================= */

  const formatNumber = (v) => Number(v || 0).toLocaleString();

  /* =============================
     UI
  ============================= */

  return (

    <div style={{ background: "#F7F9FC", minHeight: "100vh", padding: "25px" }}>

      {/* DASHBOARD */}

      <div className="row g-4 mb-4">

        {[
          { title: "Total Sales", value: totalSales, color: "#2563EB" },
          { title: "Total Profit", value: totalProfit, color: "#16A34A" },
          { title: "Stock Value", value: totalStockValue, color: "#0EA5A4" },
          { title: "Low Stock", value: lowStockProducts.length, color: "#DC2626", click: () => setShowLowStock(!showLowStock) }
        ].map((card, i) => (

          <div key={i} className="col-md-3">

            <div
              className="card border-0 shadow-lg"
              style={{
                borderRadius: "16px",
                cursor: card.click ? "pointer" : "default"
              }}
              onClick={card.click}
            >

              <div className="card-body text-center">

                <p style={{ color: "#6B7280" }}>{card.title}</p>

                <h2 style={{ color: card.color, fontWeight: "700" }}>
                  {formatNumber(card.value)}
                </h2>

              </div>

            </div>

          </div>

        ))}

      </div>

      {/* TIME PERIOD STATS */}

      <div className="row g-4 mb-4">

        {[
          { label: "Today", value: stats.day },
          { label: "This Week", value: stats.week },
          { label: "This Month", value: stats.month },
          { label: "This Year", value: stats.year }
        ].map((stat, i) => (

          <div key={i} className="col-md-3">

            <div className="card border-0 shadow-sm" style={{ borderRadius: "12px", background: "#FFFFFF" }}>

              <div className="card-body text-center">

                <p style={{ color: "#9CA3AF", fontSize: "12px", fontWeight: "600", textTransform: "uppercase" }}>{stat.label}</p>

                <h3 style={{ color: "#1F2937", fontWeight: "700" }}>

                  RWF {formatNumber(stat.value)}

                </h3>

              </div>

            </div>

          </div>

        ))}

      </div>

      {/* LOW STOCK */}

      {showLowStock && (

        <div className="card shadow-lg mb-4 border-0" style={{ borderRadius: "16px" }}>

          <div
            style={{
              background: "#DC2626",
              color: "white",
              padding: "12px",
              borderRadius: "16px 16px 0 0"
            }}
          >
            Low Stock Drinks
          </div>

          <table className="table text-center mb-0">

            <thead style={{ background: "#1A2238", color: "white" }}>
              <tr>
                <th>#</th>
                <th>Drink</th>
                <th>Remaining</th>
              </tr>
            </thead>

            <tbody>

              {lowStockProducts.map((p, i) => (

                <tr key={p.id}>
                  <td>{i + 1}</td>
                  <td>{p.name}</td>
                  <td style={{ color: "#DC2626", fontWeight: "600" }}>
                    {p.closing_stock}
                  </td>
                </tr>

              ))}

            </tbody>

          </table>

        </div>

      )}

      {/* HEADER */}

      <div className="card shadow-lg mb-4 border-0" style={{ borderRadius: "16px" }}>

        <div className="card-body d-flex justify-content-between align-items-center">

          <h4 style={{ fontWeight: "700", color: "#1A2238" }}>
            Bar Management
          </h4>

          <div className="d-flex align-items-center gap-2">

            <button
              className="btn btn-dark btn-sm"
              onClick={() => changeDate(-1)}
            >
              ◀
            </button>

            <strong>{selectedDate}</strong>

            <button
              className="btn btn-dark btn-sm"
              disabled={selectedDate === today}
              onClick={() => changeDate(1)}
            >
              ▶
            </button>

            <ClosingComment selectedDate={selectedDate} department="bar" />
<ClosingSubmit selectedDate={selectedDate} />

            {!isAdmin && !isPastDate && dirtyItems.length > 0 && (
              <button
                onClick={() => setConfirmItems(dirtyItems)}
                className="btn btn-success btn-sm ms-2 shadow-sm"
                style={{ fontWeight: "700", borderRadius: "20px", padding: "6px 15px" }}
              >
                <i className="bi bi-check2-all me-1"></i> Save All ({dirtyItems.length})
              </button>
            )}

            <button
              onClick={() => setShowExpenseModal(true)}
              className="btn btn-outline-danger btn-sm ms-2"
              style={{ fontWeight: "600", borderRadius: "20px", padding: "6px 15px" }}
            >
              💸 Add Expense
            </button>

            {isSuperAdmin && (
              <button
                onClick={handleAdd}
                className="btn shadow ms-3"
                style={{
                  background: "#2563EB",
                  color: "white",
                  border: "none",
                  padding: "8px 20px",
                  borderRadius: "25px",
                  fontWeight: "600"
                }}
              >
                ➕ Add Drink
              </button>
            )}

          </div>

        </div>

      </div>

      {/* TABLE */}

      <div className="card shadow-lg border-0" style={{ borderRadius: "16px" }}>

        <div className="table-responsive">

          <table className="table table-hover text-center align-middle">

            <thead style={{ background: "#1A2238", color: "white" }}>

              <tr>
                <th>#</th>
                <th>Product</th>
                <th>Cost</th>
                <th>Price</th>
                <th>Opening</th>
                <th>Stock In</th>
                <th>Total</th>
                <th>Sold</th>
                <th>Closing</th>
                <th>Sales</th>
                {!isAdmin && !isPastDate && <th>Save</th>}
                {isSuperAdmin && (
                <th>Action</th>
                )}
              </tr>

            </thead>

            <tbody>

              {loading ? (

                <tr>
                  <td colSpan={isSuperAdmin ? 11 : !isAdmin && !isPastDate ? 11 : 10}>Loading...</td>
                </tr>

              ) : products.length === 0 ? (

                <tr>
                  <td colSpan={isSuperAdmin ? 11 : !isAdmin && !isPastDate ? 11 : 10}>No drinks</td>
                </tr>

              ) : (

                products.map((p, i) => {

                  const opening = Number(p.opening_stock || 0);
                  const entree = Number(p.entree || 0);
                  const sold = Number(p.sold || 0);

                  const price = Number(p.price || 0);
                  const cost = Number(p.initial_price || 0);

                  const total = opening + entree;
                  const closing = total - sold;

                  const sales = sold * price;

                  const isLow = closing < 5;

                  const entreeLocked = isFieldLocked(p, "entree");
                  const soldLocked = isFieldLocked(p, "sold");
                  const pendingEntree = getPendingRequest(p.id, "entree");
                  const pendingSold = getPendingRequest(p.id, "sold");
                  const { entreeChanged, soldChanged } = getRowChanges(p);
                  const rowDraft = drafts[p.id] || { entree: String(entree), sold: String(sold) };

                  return (

                    <tr
                      key={p.id}
                      style={{
                        background: isLow ? "#FEE2E2" : "white"
                      }}
                    >

                      <td>{i + 1}</td>

                      <td style={{ fontWeight: "600", maxWidth: "150px", whiteSpace: "normal", wordBreak: "break-word" }}>
                        {p.name}
                      </td>

                      <td>{formatNumber(cost)}</td>

                      <td>{formatNumber(price)}</td>

                      <td>{opening}</td>

                      <td>
                        {isAdmin ? (
                          <input
                            type="number"
                            className="form-control form-control-sm text-center"
                            value={entree}
                            onChange={(e) => setProducts(products.map(prod => prod.id === p.id ? { ...prod, entree: e.target.value } : prod))}
                            onBlur={(e) => handleEntreeChange(p, e.target.value)}
                          />
                        ) : isPastDate ? (
                          <span className="fw-semibold">{entree}</span>
                        ) : entreeLocked ? (
                          <div className="d-flex flex-column align-items-center gap-1">
                            <span className="fw-semibold">
                              <i className="bi bi-lock-fill text-secondary me-1" title="Locked"></i>
                              {entree}
                            </span>
                            {pendingEntree ? (
                              <span className="badge bg-warning text-dark">Pending: {pendingEntree.new_value}</span>
                            ) : (
                              <button
                                type="button"
                                className="btn btn-outline-primary btn-sm py-0 px-2"
                                style={{ fontSize: "11px" }}
                                onClick={() =>
                                  setEditReqModal({
                                    product: p,
                                    field: "entree",
                                    currentValue: entree,
                                    newValue: String(entree),
                                  })
                                }
                              >
                                Edit
                              </button>
                            )}
                          </div>
                        ) : (
                          <input
                            type="number"
                            min="0"
                            className={`form-control form-control-sm text-center ${entreeChanged ? "border-success border-2" : ""}`}
                            value={rowDraft.entree}
                            onChange={(e) => updateDraft(p.id, "entree", e.target.value)}
                          />
                        )}
                      </td>

                      <td style={{ fontWeight: "600" }}>
                        {total}
                      </td>

                      <td>
                        {isAdmin ? (
                          <input
                            type="number"
                            className="form-control form-control-sm text-center"
                            value={sold}
                            onChange={(e) => setProducts(products.map(prod => prod.id === p.id ? { ...prod, sold: e.target.value } : prod))}
                            onBlur={(e) => handleSoldChange(p, e.target.value)}
                          />
                        ) : isPastDate ? (
                          <span className="fw-semibold">{sold}</span>
                        ) : soldLocked ? (
                          <div className="d-flex flex-column align-items-center gap-1">
                            <span className="fw-semibold">
                              <i className="bi bi-lock-fill text-secondary me-1" title="Locked"></i>
                              {sold}
                            </span>
                            {pendingSold ? (
                              <span className="badge bg-warning text-dark">Pending: {pendingSold.new_value}</span>
                            ) : (
                              <button
                                type="button"
                                className="btn btn-outline-primary btn-sm py-0 px-2"
                                style={{ fontSize: "11px" }}
                                onClick={() =>
                                  setEditReqModal({
                                    product: p,
                                    field: "sold",
                                    currentValue: sold,
                                    newValue: String(sold),
                                  })
                                }
                              >
                                Edit
                              </button>
                            )}
                          </div>
                        ) : (
                          <input
                            type="number"
                            min="0"
                            className={`form-control form-control-sm text-center ${soldChanged ? "border-success border-2" : ""}`}
                            value={rowDraft.sold}
                            onChange={(e) => updateDraft(p.id, "sold", e.target.value)}
                          />
                        )}
                      </td>

                      <td className={isLow ? "text-danger fw-bold" : ""}>
                        {closing}
                      </td>

                      <td style={{ color: "#16A34A", fontWeight: "700" }}>
                        {formatNumber(sales)}
                      </td>

                      {!isAdmin && !isPastDate && (
                        <td>
                          {entreeLocked && soldLocked ? (
                            <span className="badge bg-secondary">Locked</span>
                          ) : (entreeChanged || soldChanged) ? (
                            <button
                              type="button"
                              className="btn btn-success btn-sm"
                              onClick={() =>
                                setConfirmItems([{ product: p, ...getRowChanges(p) }])
                              }
                            >
                              Save
                            </button>
                          ) : (
                            <button
                              type="button"
                              className="btn btn-outline-secondary btn-sm"
                              disabled
                              title="Edit Stock In or Sold to enable Save"
                            >
                              Save
                            </button>
                          )}
                        </td>
                      )}

                      {isSuperAdmin && (
                        <td>
                          <button className="btn btn-sm btn-outline-primary me-2 mb-1" onClick={() => handleEdit(p)}>Edit</button>
                          <button className="btn btn-sm btn-outline-danger mb-1" onClick={() => handleDelete(p.id)}>Delete</button>
                        </td>
                      )}

                    </tr>

                  );

                })

              )}

            </tbody>

          </table>

        </div>

      </div>

      {/* ===== CONFIRM SAVE & LOCK MODAL ===== */}
      {confirmItems && (
        <div className="modal show d-block" tabIndex="-1" style={{ backgroundColor: "rgba(0,0,0,0.5)" }}>
          <div className="modal-dialog modal-dialog-centered">
            <div className="modal-content border-0 shadow-lg">
              <div className="modal-header bg-success text-white">
                <h5 className="modal-title fw-bold">Confirm Save & Lock</h5>
                <button type="button" className="btn-close btn-close-white" onClick={() => !savingChanges && setConfirmItems(null)}></button>
              </div>
              <div className="modal-body p-4 text-start">
                <p className="mb-3">Are you sure you want to save these changes?</p>
                <div className="list-group mb-3" style={{ maxHeight: "240px", overflowY: "auto" }}>
                  {confirmItems.map((item) => (
                    <div key={item.product.id} className="list-group-item">
                      <div className="fw-bold">{item.product.name}</div>
                      {item.entreeChanged && (
                        <div className="small text-muted">
                          Stock In: <strong>{item.product.entree ?? 0}</strong> → <strong className="text-success">{item.entreeVal}</strong> (will lock Stock In)
                        </div>
                      )}
                      {item.soldChanged && (
                        <div className="small text-muted">
                          Sold: <strong>{item.product.sold ?? 0}</strong> → <strong className="text-success">{item.soldVal}</strong> (will lock Sold)
                        </div>
                      )}
                    </div>
                  ))}
                </div>
                <div className="alert alert-warning py-2 small mb-0">
                  Once saved, only the changed field(s) will be locked. Changing a locked field later requires admin approval.
                </div>
              </div>
              <div className="modal-footer border-0 pb-4 pe-4">
                <button type="button" className="btn btn-light px-4" onClick={() => setConfirmItems(null)} disabled={savingChanges}>
                  Cancel
                </button>
                <button type="button" className="btn btn-success px-4 fw-bold" onClick={confirmAndSave} disabled={savingChanges}>
                  {savingChanges ? "Saving..." : "Yes, Save & Lock"}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ===== REQUEST EDIT MODAL (LOCKED FIELD) ===== */}
      {editReqModal && (
        <div className="modal show d-block" tabIndex="-1" style={{ backgroundColor: "rgba(0,0,0,0.5)" }}>
          <div className="modal-dialog modal-dialog-centered">
            <div className="modal-content border-0 shadow-lg">
              <div className="modal-header bg-primary text-white">
                <h5 className="modal-title fw-bold">Request Value Edit</h5>
                <button type="button" className="btn-close btn-close-white" onClick={() => !sendingRequest && setEditReqModal(null)}></button>
              </div>
              <div className="modal-body p-4 text-start">
                <p className="text-muted small mb-2">
                  {editReqModal.product.name} · <strong>{editReqModal.field === "entree" ? "Stock In" : "Sold"}</strong>
                </p>
                <div className="d-flex justify-content-between mb-3">
                  <span className="text-muted">Current locked value</span>
                  <strong>{editReqModal.currentValue}</strong>
                </div>
                <label className="form-label fw-semibold">New value</label>
                <input
                  type="number"
                  min="0"
                  className="form-control form-control-lg"
                  value={editReqModal.newValue}
                  onChange={(e) => setEditReqModal({ ...editReqModal, newValue: e.target.value })}
                  autoFocus
                />
                <div className="alert alert-info py-2 small mt-3 mb-0">
                  This will not update immediately. An admin must approve your request first.
                </div>
              </div>
              <div className="modal-footer border-0 pb-4 pe-4">
                <button type="button" className="btn btn-light px-4" onClick={() => setEditReqModal(null)} disabled={sendingRequest}>
                  Cancel
                </button>
                <button type="button" className="btn btn-primary px-4 fw-bold" onClick={submitEditRequest} disabled={sendingRequest}>
                  {sendingRequest ? "Sending..." : "Save Request"}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ===== ADD EXPENSE MODAL ===== */}
      {showExpenseModal && (
        <div className="modal show d-block" tabIndex="-1" style={{ backgroundColor: 'rgba(0,0,0,0.5)' }}>
          <div className="modal-dialog modal-dialog-centered">
            <div className="modal-content border-0 shadow-lg">
              <div className="modal-header bg-danger text-white">
                <h5 className="modal-title fw-bold">Add Bar Expense</h5>
                <button type="button" className="btn-close btn-close-white" onClick={() => setShowExpenseModal(false)}></button>
              </div>
              <div className="modal-body p-4 text-start">
                
                <div className="mb-3">
                  <label className="form-label fw-semibold text-muted">Expense Name</label>
                  <input 
                    type="text" 
                    className="form-control form-control-lg" 
                    value={newExpense.name} 
                    onChange={(e) => setNewExpense({ ...newExpense, name: e.target.value })} 
                    placeholder="e.g. Buying ice"
                    autoFocus
                  />
                </div>

                <div className="mb-3">
                  <label className="form-label fw-semibold text-muted">Amount (RWF)</label>
                  <input 
                    type="number" 
                    className="form-control form-control-lg" 
                    value={newExpense.amount} 
                    onChange={(e) => setNewExpense({ ...newExpense, amount: e.target.value })} 
                    placeholder="e.g. 5000"
                  />
                </div>

              </div>
              <div className="modal-footer border-0 pb-4 pe-4">
                <button type="button" className="btn btn-light px-4" onClick={() => setShowExpenseModal(false)}>Cancel</button>
                <button type="button" className="btn btn-danger px-4 fw-bold" onClick={submitExpense}>Save Expense</button>
              </div>
            </div>
          </div>
        </div>
      )}

    </div>

  );

}

export default Bar;