import React, { useEffect, useState } from "react";
import {
  View,
  Text,
  ScrollView,
  FlatList,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  Modal,
  ActivityIndicator,
  Alert,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import apiClient from "../api/apiClient";
import { useAuth } from "../context/AuthContext";
import ClosingCommentModal from "../components/ClosingCommentModal";
import ClosingSubmitModal from "../components/ClosingSubmitModal";

const today = new Date().toISOString().split("T")[0];

export default function BarScreen() {
  const { user } = useAuth();
  const isAdmin = ["SUPER_ADMIN", "ADMIN"].includes(user?.role);

  const [products, setProducts] = useState([]);
  const [selectedDate, setSelectedDate] = useState(today);
  const [loading, setLoading] = useState(false);
  const isPastDate = selectedDate < today;

  const [totalSales, setTotalSales] = useState(0);
  const [totalProfit, setTotalProfit] = useState(0);
  const [totalStockValue, setTotalStockValue] = useState(0);
  const [lowStockProducts, setLowStockProducts] = useState([]);
  const [showLowStock, setShowLowStock] = useState(false);

  const [stats, setStats] = useState({ day: 0, week: 0, month: 0, year: 0 });

  const [addModal, setAddModal] = useState(false);
  const [form, setForm] = useState({ name: "", initial_price: "", price: "", opening_stock: "" });

  const [editModal, setEditModal] = useState(false);
  const [editForm, setEditForm] = useState(null);

  const [drafts, setDrafts] = useState({});
  const [editRequests, setEditRequests] = useState([]);
  const [confirmItems, setConfirmItems] = useState(null);
  const [savingChanges, setSavingChanges] = useState(false);
  const [editReqModal, setEditReqModal] = useState(null);
  const [sendingRequest, setSendingRequest] = useState(false);

  const fetchProducts = async (date) => {
    try {
      setLoading(true);
      const res = await apiClient.get("/bar", { params: { date } });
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
      let sales = 0, profit = 0, stockValue = 0;
      const low = [];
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
        if (closing < 5) low.push({ ...p, closing_stock: closing });
      });
      setTotalSales(sales);
      setTotalProfit(profit);
      setTotalStockValue(stockValue);
      setLowStockProducts(low);
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  const fetchStats = async () => {
    try {
      const res = await apiClient.get("/bar/stats/timePeriods");
      setStats(res.data);
    } catch (err) {
      console.error(err);
    }
  };

  const fetchEditRequests = async (date) => {
    try {
      const res = await apiClient.get("/bar/edit-requests", {
        params: { date, status: "PENDING" },
      });
      setEditRequests(Array.isArray(res.data) ? res.data : res.data?.requests || []);
    } catch {
      setEditRequests([]);
    }
  };

  useEffect(() => {
    fetchProducts(selectedDate);
    fetchEditRequests(selectedDate);
    fetchStats();
  }, [selectedDate]);

  const changeDate = (days) => {
    const newDate = new Date(selectedDate);
    newDate.setDate(newDate.getDate() + days);
    const formatted = newDate.toISOString().split("T")[0];
    if (formatted > today) return;
    setSelectedDate(formatted);
  };

  const handleAdd = async () => {
    if (!form.name.trim()) return Alert.alert("Error", "Product name is required");
    try {
      await apiClient.post("/bar", {
        name: form.name,
        initial_price: Number(form.initial_price),
        price: Number(form.price),
        opening_stock: Number(form.opening_stock),
        date: selectedDate,
      });
      setAddModal(false);
      setForm({ name: "", initial_price: "", price: "", opening_stock: "" });
      fetchProducts(selectedDate);
    } catch (err) {
      Alert.alert("Error", "Failed to add product");
    }
  };

  const handleEditSubmit = async () => {
    if (!editForm || !editForm.name.trim()) return Alert.alert("Error", "Product name is required");
    try {
      await apiClient.put(`/bar/edit/${editForm.id}`, {
        name: editForm.name,
        initial_price: Number(editForm.initial_price),
        price: Number(editForm.price),
        opening_stock: Number(editForm.opening_stock),
        date: selectedDate,
      });
      setEditModal(false);
      setEditForm(null);
      fetchProducts(selectedDate);
    } catch (err) {
      Alert.alert("Error", "Failed to edit product");
    }
  };

  const handleDeletePress = (id) => {
    Alert.alert(
      "Delete Product",
      "Are you sure you want to delete this?",
      [
        { text: "Cancel", style: "cancel" },
        { 
          text: "Delete", 
          style: "destructive",
          onPress: async () => {
            try {
              await apiClient.delete(`/bar/${id}`);
              fetchProducts(selectedDate);
            } catch (err) {
              Alert.alert("Error", "Failed to delete product");
            }
          }
        }
      ]
    );
  };

  const handleEntreeChange = async (id, value) => {
    try {
      await apiClient.put(`/bar/entree/${id}`, { entree: Number(value), date: selectedDate });
      fetchProducts(selectedDate);
    } catch (err) {
      console.error(err);
    }
  };

  const handleSoldChange = async (id, value) => {
    try {
      await apiClient.put(`/bar/sold/${id}`, { sold: Number(value), date: selectedDate });
      fetchProducts(selectedDate);
    } catch (err) {
      console.error(err);
    }
  };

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
          await apiClient.put(`/bar/entree/${item.product.id}`, {
            entree: item.entreeVal,
            date: selectedDate,
            lock: true,
          });
        }
        if (item.soldChanged) {
          await apiClient.put(`/bar/sold/${item.product.id}`, {
            sold: item.soldVal,
            date: selectedDate,
            lock: true,
          });
        }
      }
      setConfirmItems(null);
      await fetchProducts(selectedDate);
    } catch (err) {
      Alert.alert("Error", err.response?.data?.message || "Failed to save changes");
    } finally {
      setSavingChanges(false);
    }
  };

  const submitEditRequest = async () => {
    if (!editReqModal) return;
    const { product, field, currentValue, newValue } = editReqModal;
    if (newValue === "" || Number(newValue) < 0 || Number.isNaN(Number(newValue))) {
      Alert.alert("Invalid value", "Please enter a valid number.");
      return;
    }
    if (Number(newValue) === Number(currentValue)) {
      Alert.alert("No change", "New value must be different from the current value.");
      return;
    }
    try {
      setSendingRequest(true);
      await apiClient.post("/bar/edit-requests", {
        product_id: product.id,
        date: selectedDate,
        field,
        old_value: Number(currentValue),
        new_value: Number(newValue),
      });
      setEditReqModal(null);
      await fetchEditRequests(selectedDate);
      Alert.alert("Sent", "Edit request sent to admin for approval.");
    } catch (err) {
      Alert.alert("Error", err.response?.data?.message || "Failed to send edit request");
    } finally {
      setSendingRequest(false);
    }
  };

  const fmt = (v) => Number(v || 0).toLocaleString();

  const renderProduct = ({ item: p, index }) => {
    const opening = Number(p.opening_stock || 0);
    const entree = Number(p.entree || 0);
    const sold = Number(p.sold || 0);
    const price = Number(p.price || 0);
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

    const renderFieldCell = (field, rawValue, locked, pendingReq, changed, draftVal) => {
      if (isAdmin) {
        return (
          <ProductInput
            value={String(rawValue)}
            onSubmit={(v) => (field === "entree" ? handleEntreeChange(p.id, v) : handleSoldChange(p.id, v))}
          />
        );
      }
      if (isPastDate) {
        return <Text style={styles.cell}>{rawValue}</Text>;
      }
      if (locked) {
        return (
          <View style={styles.lockedCell}>
            <View style={styles.lockedValRow}>
              <Ionicons name="lock-closed" size={9} color="#6b7280" />
              <Text style={styles.lockedValText}>{rawValue}</Text>
            </View>
            {pendingReq ? (
              <Text style={styles.pendingBadge}>Pend:{pendingReq.new_value}</Text>
            ) : (
              <TouchableOpacity
                style={styles.reqEditBtn}
                onPress={() =>
                  setEditReqModal({
                    product: p,
                    field,
                    currentValue: rawValue,
                    newValue: String(rawValue),
                  })
                }
              >
                <Text style={styles.reqEditText}>Edit</Text>
              </TouchableOpacity>
            )}
          </View>
        );
      }
      return (
        <TextInput
          style={[styles.inlineInput, changed && styles.inlineInputDirty]}
          value={draftVal}
          onChangeText={(v) => updateDraft(p.id, field, v)}
          keyboardType="numeric"
          selectTextOnFocus
        />
      );
    };

    return (
      <View style={[styles.row, isLow && styles.rowLow]}>
        <Text style={[styles.cell, styles.cellNum]}>{index + 1}</Text>
        <Text style={[styles.cell, styles.cellName]} numberOfLines={1}>{p.name}</Text>
        <Text style={styles.cell}>{opening}</Text>
        {renderFieldCell("entree", entree, entreeLocked, pendingEntree, entreeChanged, rowDraft.entree)}
        <Text style={styles.cell}>{total}</Text>
        {renderFieldCell("sold", sold, soldLocked, pendingSold, soldChanged, rowDraft.sold)}
        <Text style={[styles.cell, isLow && styles.textDanger]}>{closing}</Text>
        <Text style={[styles.cell, styles.textGreen]}>{fmt(sales)}</Text>
        <View style={styles.actionCell}>
          {!isAdmin && !isPastDate && (
            entreeLocked && soldLocked ? (
              <Ionicons name="lock-closed" size={13} color="#6b7280" />
            ) : (entreeChanged || soldChanged) ? (
              <TouchableOpacity
                style={styles.rowSaveBtn}
                onPress={() => setConfirmItems([{ product: p, ...getRowChanges(p) }])}
              >
                <Text style={styles.rowSaveText}>Save</Text>
              </TouchableOpacity>
            ) : (
              <View style={styles.rowSaveBtnDisabled}>
                <Text style={styles.rowSaveTextDisabled}>Save</Text>
              </View>
            )
          )}
          {isAdmin && (
            <>
              <TouchableOpacity onPress={() => { setEditForm(p); setEditModal(true); }} style={styles.iconBtn}>
                <Ionicons name="pencil" size={14} color="#2563EB" />
              </TouchableOpacity>
              <TouchableOpacity onPress={() => handleDeletePress(p.id)} style={styles.iconBtn}>
                <Ionicons name="trash" size={14} color="#DC2626" />
              </TouchableOpacity>
            </>
          )}
        </View>
      </View>
    );
  };

  return (
    <ScrollView style={styles.container} contentContainerStyle={{ paddingBottom: 80 }}>
      {/* Summary Cards */}
      <View style={styles.cardRow}>
        {[
          { label: "Total Sales", value: fmt(totalSales), color: "#2563EB" },
          { label: "Total Profit", value: fmt(totalProfit), color: "#16A34A" },
          { label: "Stock Value", value: fmt(totalStockValue), color: "#0EA5E9" },
          { label: "Low Stock", value: String(lowStockProducts.length), color: "#DC2626", onPress: () => setShowLowStock(!showLowStock) },
        ].map((c, i) => (
          <TouchableOpacity key={i} style={styles.summaryCard} onPress={c.onPress} disabled={!c.onPress}>
            <Text style={styles.summaryLabel}>{c.label}</Text>
            <Text style={[styles.summaryValue, { color: c.color }]}>{c.value}</Text>
          </TouchableOpacity>
        ))}
      </View>

      {/* Time Period Stats */}
      <View style={styles.statsRow}>
        {[
          { label: "Today", value: stats.day },
          { label: "Week", value: stats.week },
          { label: "Month", value: stats.month },
          { label: "Year", value: stats.year },
        ].map((s, i) => (
          <View key={i} style={styles.statCard}>
            <Text style={styles.statLabel}>{s.label}</Text>
            <Text style={styles.statValue}>{fmt(s.value)}</Text>
          </View>
        ))}
      </View>

      {/* Low Stock Panel */}
      {showLowStock && lowStockProducts.length > 0 && (
        <View style={styles.lowStockPanel}>
          <Text style={styles.lowStockTitle}>Low Stock Drinks</Text>
          {lowStockProducts.map((p) => (
            <View key={p.id} style={styles.lowStockRow}>
              <Text style={styles.lowStockName}>{p.name}</Text>
              <Text style={styles.lowStockQty}>{p.closing_stock}</Text>
            </View>
          ))}
        </View>
      )}

      {/* Header */}
      <View style={styles.header}>
        <Text style={styles.headerTitle}>Bar Management</Text>
        <View style={styles.headerRight}>
          <TouchableOpacity style={styles.arrowBtn} onPress={() => changeDate(-1)}>
            <Text style={styles.arrowText}>◀</Text>
          </TouchableOpacity>
          <Text style={styles.dateText}>{selectedDate}</Text>
          <TouchableOpacity style={styles.arrowBtn} onPress={() => changeDate(1)} disabled={selectedDate === today}>
            <Text style={[styles.arrowText, selectedDate === today && styles.disabled]}>▶</Text>
          </TouchableOpacity>
          <ClosingCommentModal selectedDate={selectedDate} department="bar" />
          <ClosingSubmitModal selectedDate={selectedDate} />
          {!isAdmin && !isPastDate && dirtyItems.length > 0 && (
            <TouchableOpacity style={styles.saveAllBtn} onPress={() => setConfirmItems(dirtyItems)}>
              <Text style={styles.saveAllText}>Save All ({dirtyItems.length})</Text>
            </TouchableOpacity>
          )}
          <TouchableOpacity style={styles.addBtn} onPress={() => setAddModal(true)}>
            <Text style={styles.addBtnText}>+ Add</Text>
          </TouchableOpacity>
        </View>
      </View>

      {/* Table */}
      <View style={styles.tableContainer}>
        <View style={styles.tableHeader}>
          {["#", "Product", "Open", "StockIn", "Total", "Sold", "Close", "Sales", "Acts"].map((h) => (
            <Text key={h} style={styles.th}>{h}</Text>
          ))}
        </View>
        {loading ? (
          <ActivityIndicator color="#145A32" style={{ marginVertical: 20 }} />
        ) : products.length === 0 ? (
          <Text style={styles.emptyText}>No drinks for this date</Text>
        ) : (
          <FlatList
            data={products}
            keyExtractor={(p) => String(p.id)}
            renderItem={renderProduct}
            scrollEnabled={false}
          />
        )}
      </View>

      {/* Add Modal */}
      <Modal visible={addModal} transparent animationType="slide">
        <View style={styles.modalOverlay}>
          <View style={styles.modalCard}>
            <Text style={styles.modalTitle}>Add Drink</Text>
            {[
              { label: "Product Name", key: "name", keyboard: "default" },
              { label: "Cost Price", key: "initial_price", keyboard: "numeric" },
              { label: "Selling Price", key: "price", keyboard: "numeric" },
              { label: "Opening Stock", key: "opening_stock", keyboard: "numeric" },
            ].map((f) => (
              <View key={f.key} style={styles.inputGroup}>
                <Text style={styles.inputLabel}>{f.label}</Text>
                <TextInput
                  style={styles.input}
                  value={form[f.key]}
                  onChangeText={(v) => setForm({ ...form, [f.key]: v })}
                  keyboardType={f.keyboard}
                  placeholderTextColor="#999"
                  placeholder={f.label}
                />
              </View>
            ))}
            <View style={styles.modalBtns}>
              <TouchableOpacity style={styles.cancelBtn} onPress={() => setAddModal(false)}>
                <Text style={styles.cancelText}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity style={styles.confirmBtn} onPress={handleAdd}>
                <Text style={styles.confirmText}>Add</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* Confirm Save & Lock Modal */}
      <Modal visible={!!confirmItems} transparent animationType="slide">
        <View style={styles.modalOverlay}>
          <View style={styles.modalCard}>
            <Text style={styles.modalTitle}>Confirm Save & Lock</Text>
            <Text style={styles.confirmSub}>Are you sure you want to save these changes?</Text>
            <ScrollView style={{ maxHeight: 220, marginBottom: 12 }}>
              {(confirmItems || []).map((item) => (
                <View key={item.product.id} style={styles.confirmItem}>
                  <Text style={styles.confirmName}>{item.product.name}</Text>
                  {item.entreeChanged && (
                    <Text style={styles.confirmDetail}>
                      Stock In: {item.product.entree ?? 0} → {item.entreeVal} (locks Stock In)
                    </Text>
                  )}
                  {item.soldChanged && (
                    <Text style={styles.confirmDetail}>
                      Sold: {item.product.sold ?? 0} → {item.soldVal} (locks Sold)
                    </Text>
                  )}
                </View>
              ))}
            </ScrollView>
            <Text style={styles.lockWarn}>
              Only the changed field(s) will be locked. Changing a locked field later requires admin approval.
            </Text>
            <View style={styles.modalBtns}>
              <TouchableOpacity style={styles.cancelBtn} onPress={() => setConfirmItems(null)} disabled={savingChanges}>
                <Text style={styles.cancelText}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity style={styles.confirmBtn} onPress={confirmAndSave} disabled={savingChanges}>
                <Text style={styles.confirmText}>{savingChanges ? "Saving..." : "Yes, Save & Lock"}</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* Request Edit Modal */}
      <Modal visible={!!editReqModal} transparent animationType="slide">
        <View style={styles.modalOverlay}>
          <View style={styles.modalCard}>
            <Text style={styles.modalTitle}>Request Value Edit</Text>
            {editReqModal && (
              <>
                <Text style={styles.confirmSub}>
                  {editReqModal.product.name} · {editReqModal.field === "entree" ? "Stock In" : "Sold"}
                </Text>
                <Text style={styles.lockWarn}>Current locked value: {editReqModal.currentValue}</Text>
                <View style={styles.inputGroup}>
                  <Text style={styles.inputLabel}>New value</Text>
                  <TextInput
                    style={styles.input}
                    value={editReqModal.newValue}
                    onChangeText={(v) => setEditReqModal({ ...editReqModal, newValue: v })}
                    keyboardType="numeric"
                    placeholder="0"
                    placeholderTextColor="#999"
                  />
                </View>
                <Text style={styles.lockWarn}>
                  This will not update immediately. An admin must approve your request first.
                </Text>
              </>
            )}
            <View style={styles.modalBtns}>
              <TouchableOpacity style={styles.cancelBtn} onPress={() => setEditReqModal(null)} disabled={sendingRequest}>
                <Text style={styles.cancelText}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity style={styles.confirmBtn} onPress={submitEditRequest} disabled={sendingRequest}>
                <Text style={styles.confirmText}>{sendingRequest ? "Sending..." : "Save Request"}</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* Edit Modal */}
      <Modal visible={editModal} transparent animationType="slide">
        <View style={styles.modalOverlay}>
          <View style={styles.modalCard}>
            <Text style={styles.modalTitle}>Edit Drink</Text>
            {editForm && [
              { label: "Product Name", key: "name", keyboard: "default" },
              { label: "Cost Price", key: "initial_price", keyboard: "numeric" },
              { label: "Selling Price", key: "price", keyboard: "numeric" },
              { label: "Opening Stock", key: "opening_stock", keyboard: "numeric" },
            ].map((f) => (
              <View key={f.key} style={styles.inputGroup}>
                <Text style={styles.inputLabel}>{f.label}</Text>
                <TextInput
                  style={styles.input}
                  value={String(editForm[f.key] || "")}
                  onChangeText={(v) => setEditForm({ ...editForm, [f.key]: v })}
                  keyboardType={f.keyboard}
                  placeholderTextColor="#999"
                  placeholder={f.label}
                />
              </View>
            ))}
            <View style={styles.modalBtns}>
              <TouchableOpacity style={styles.cancelBtn} onPress={() => { setEditModal(false); setEditForm(null); }}>
                <Text style={styles.cancelText}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity style={styles.confirmBtn} onPress={handleEditSubmit}>
                <Text style={styles.confirmText}>Save</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
    </ScrollView>
  );
}

function ProductInput({ value, onSubmit }) {
  const [val, setVal] = useState(value);
  useEffect(() => { setVal(value); }, [value]);
  return (
    <TextInput
      style={styles.inlineInput}
      value={val}
      onChangeText={setVal}
      keyboardType="numeric"
      onEndEditing={() => onSubmit(val)}
      selectTextOnFocus
    />
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: "#f2f2f2" },
  cardRow: { flexDirection: "row", flexWrap: "wrap", padding: 10, gap: 8 },
  summaryCard: {
    flex: 1, minWidth: "45%", backgroundColor: "#fff", borderRadius: 12,
    padding: 14, alignItems: "center", margin: 2,
    shadowColor: "#000", shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.08, shadowRadius: 6, elevation: 3,
  },
  summaryLabel: { fontSize: 11, color: "#6B7280", fontWeight: "600", textAlign: "center" },
  summaryValue: { fontSize: 20, fontWeight: "700", marginTop: 4 },
  statsRow: { flexDirection: "row", paddingHorizontal: 10, gap: 6, marginBottom: 10 },
  statCard: {
    flex: 1, backgroundColor: "#fff", borderRadius: 10, padding: 10, alignItems: "center",
    shadowColor: "#000", shadowOffset: { width: 0, height: 1 }, shadowOpacity: 0.06, shadowRadius: 4, elevation: 2,
  },
  statLabel: { fontSize: 10, color: "#9CA3AF", fontWeight: "600", textTransform: "uppercase" },
  statValue: { fontSize: 13, fontWeight: "700", color: "#1F2937", marginTop: 2 },
  lowStockPanel: { margin: 10, backgroundColor: "#fff", borderRadius: 12, overflow: "hidden", elevation: 3 },
  lowStockTitle: { backgroundColor: "#DC2626", color: "#fff", padding: 10, fontWeight: "700" },
  lowStockRow: { flexDirection: "row", justifyContent: "space-between", padding: 10, borderBottomWidth: 1, borderBottomColor: "#f0f0f0" },
  lowStockName: { fontWeight: "600" },
  lowStockQty: { color: "#DC2626", fontWeight: "700" },
  header: {
    flexDirection: "row", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", rowGap: 10,
    backgroundColor: "#fff", margin: 10, borderRadius: 12, padding: 14, elevation: 3,
  },
  headerTitle: { fontSize: 15, fontWeight: "700", color: "#1A2238" },
  headerRight: { flexDirection: "row", alignItems: "center", flexWrap: "wrap", rowGap: 8, gap: 6, flexShrink: 1 },
  arrowBtn: { backgroundColor: "#1A2238", borderRadius: 6, padding: 6 },
  arrowText: { color: "#fff", fontWeight: "700" },
  disabled: { opacity: 0.4 },
  dateText: { fontWeight: "700", fontSize: 12, color: "#1A2238" },
  addBtn: { backgroundColor: "#145A32", borderRadius: 20, paddingHorizontal: 14, paddingVertical: 7, marginLeft: 6 },
  addBtnText: { color: "#fff", fontWeight: "700", fontSize: 12 },
  tableContainer: { margin: 10, backgroundColor: "#fff", borderRadius: 12, overflow: "hidden", elevation: 3 },
  tableHeader: { flexDirection: "row", backgroundColor: "#1A2238", paddingVertical: 10, paddingHorizontal: 4 },
  th: { flex: 1, color: "#fff", fontSize: 10, fontWeight: "700", textAlign: "center" },
  row: { flexDirection: "row", paddingVertical: 8, paddingHorizontal: 4, borderBottomWidth: 1, borderBottomColor: "#f0f0f0", alignItems: "center" },
  rowLow: { backgroundColor: "#FEE2E2" },
  cell: { flex: 1, fontSize: 10, textAlign: "center", color: "#333" },
  cellNum: { flex: 0.5 },
  cellName: { flex: 1.5, fontWeight: "600" },
  textDanger: { color: "#DC2626", fontWeight: "700" },
  textGreen: { color: "#16A34A", fontWeight: "700" },
  emptyText: { textAlign: "center", padding: 20, color: "#666" },
  inlineInput: {
    flex: 1, borderWidth: 1, borderColor: "#d1d5db", borderRadius: 6,
    textAlign: "center", fontSize: 10, padding: 3, backgroundColor: "#f9fafb", marginHorizontal: 1,
  },
  inlineInputDirty: { borderColor: "#16a34a", borderWidth: 1.5, backgroundColor: "#f0fdf4" },
  lockedCell: { flex: 1, alignItems: "center", justifyContent: "center" },
  lockedValRow: { flexDirection: "row", alignItems: "center", gap: 2 },
  lockedValText: { fontSize: 10, fontWeight: "700", color: "#1f2937" },
  reqEditBtn: { marginTop: 2, backgroundColor: "#eff6ff", borderWidth: 1, borderColor: "#bfdbfe", borderRadius: 4, paddingHorizontal: 5, paddingVertical: 1 },
  reqEditText: { fontSize: 9, fontWeight: "700", color: "#2563eb" },
  pendingBadge: { marginTop: 2, fontSize: 8, fontWeight: "700", color: "#92400e", backgroundColor: "#fef3c7", paddingHorizontal: 4, paddingVertical: 1, borderRadius: 4 },
  rowSaveBtn: { backgroundColor: "#16a34a", borderRadius: 6, paddingHorizontal: 6, paddingVertical: 4 },
  rowSaveText: { color: "#fff", fontSize: 10, fontWeight: "700" },
  rowSaveBtnDisabled: { backgroundColor: "#e5e7eb", borderRadius: 6, paddingHorizontal: 6, paddingVertical: 4 },
  rowSaveTextDisabled: { color: "#9ca3af", fontSize: 10, fontWeight: "700" },
  saveAllBtn: { backgroundColor: "#16a34a", borderRadius: 20, paddingHorizontal: 12, paddingVertical: 7 },
  saveAllText: { color: "#fff", fontWeight: "700", fontSize: 12 },
  confirmSub: { fontSize: 13, color: "#4b5563", marginBottom: 10, textAlign: "center" },
  confirmItem: { backgroundColor: "#f9fafb", borderRadius: 8, padding: 10, marginBottom: 8, borderWidth: 1, borderColor: "#e5e7eb" },
  confirmName: { fontSize: 13, fontWeight: "700", color: "#1f2937" },
  confirmDetail: { fontSize: 12, color: "#374151", marginTop: 2 },
  lockWarn: { fontSize: 12, color: "#6b7280", marginBottom: 12, fontStyle: "italic" },
  modalOverlay: { flex: 1, backgroundColor: "rgba(0,0,0,0.5)", justifyContent: "center", padding: 20 },
  modalCard: { backgroundColor: "#fff", borderRadius: 20, padding: 24 },
  modalTitle: { fontSize: 18, fontWeight: "700", color: "#1A2238", marginBottom: 16, textAlign: "center" },
  inputGroup: { marginBottom: 12 },
  inputLabel: { fontSize: 13, color: "#374151", fontWeight: "600", marginBottom: 4 },
  input: {
    borderWidth: 1, borderColor: "#d1d5db", borderRadius: 10,
    paddingHorizontal: 14, paddingVertical: 10, fontSize: 14, color: "#000", backgroundColor: "#f9fafb",
  },
  modalBtns: { flexDirection: "row", gap: 12, marginTop: 8 },
  cancelBtn: { flex: 1, backgroundColor: "#f3f4f6", borderRadius: 10, padding: 12, alignItems: "center" },
  cancelText: { fontWeight: "700", color: "#374151" },
  confirmBtn: { flex: 1, backgroundColor: "#145A32", borderRadius: 10, padding: 12, alignItems: "center" },
  confirmText: { fontWeight: "700", color: "#fff" },
  actionCell: { flex: 1, flexDirection: "row", justifyContent: "space-around", alignItems: "center" },
  iconBtn: { padding: 4 },
});
