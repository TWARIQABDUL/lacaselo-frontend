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

const today = new Date().toISOString().split("T")[0];

export default function KitchenScreen() {
  const { user } = useAuth();
  const isAdmin = ["SUPER_ADMIN", "ADMIN"].includes(user?.role);

  const [foods, setFoods] = useState([]);
  const [selectedDate, setSelectedDate] = useState(today);
  const [loading, setLoading] = useState(false);
  const isPastDate = selectedDate < today;

  const [totalSales, setTotalSales] = useState(0);
  const [totalProfit, setTotalProfit] = useState(0);
  const [totalStockValue, setTotalStockValue] = useState(0);
  const [lowStockFoods, setLowStockFoods] = useState([]);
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

  const fetchFoods = async (date) => {
    try {
      setLoading(true);
      const res = await apiClient.get("/kitchen", { params: { date } });
      const list = res.data.foods || [];
      setFoods(list);
      const initialDrafts = {};
      list.forEach((f) => {
        initialDrafts[f.id] = {
          entree: String(f.entree ?? 0),
          sold: String(f.sold ?? 0),
        };
      });
      setDrafts(initialDrafts);
      let sales = 0, profit = 0, stock = 0;
      const low = [];
      list.forEach((f) => {
        const opening = Number(f.opening_stock || 0);
        const entree = Number(f.entree || 0);
        const sold = Number(f.sold || 0);
        const price = Number(f.price || 0);
        const cost = Number(f.initial_price || 0);
        const closing = opening + entree - sold;
        sales += sold * price;
        profit += sold * (price - cost);
        stock += closing * cost;
        if (closing < 5) low.push({ ...f, closing_stock: closing });
      });
      setTotalSales(sales);
      setTotalProfit(profit);
      setTotalStockValue(stock);
      setLowStockFoods(low);
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  const fetchStats = async () => {
    try {
      const res = await apiClient.get("/kitchen/stats/timePeriods");
      setStats(res.data);
    } catch (err) {
      console.error(err);
    }
  };

  const fetchEditRequests = async (date) => {
    try {
      const res = await apiClient.get("/kitchen/edit-requests", {
        params: { date, status: "PENDING" },
      });
      setEditRequests(Array.isArray(res.data) ? res.data : res.data?.requests || []);
    } catch {
      setEditRequests([]);
    }
  };

  useEffect(() => {
    fetchFoods(selectedDate);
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
    if (!form.name.trim()) return Alert.alert("Error", "Food name is required");
    try {
      await apiClient.post("/kitchen", {
        name: form.name,
        initial_price: Number(form.initial_price),
        price: Number(form.price),
        opening_stock: Number(form.opening_stock),
        date: selectedDate,
      });
      setAddModal(false);
      setForm({ name: "", initial_price: "", price: "", opening_stock: "" });
      fetchFoods(selectedDate);
    } catch (err) {
      Alert.alert("Error", "Failed to add food");
    }
  };

  const handleEditSubmit = async () => {
    if (!editForm || !editForm.name.trim()) return Alert.alert("Error", "Food name is required");
    try {
      await apiClient.put(`/kitchen/edit/${editForm.id}`, {
        name: editForm.name,
        initial_price: Number(editForm.initial_price),
        price: Number(editForm.price),
        opening_stock: Number(editForm.opening_stock),
        date: selectedDate,
      });
      setEditModal(false);
      setEditForm(null);
      fetchFoods(selectedDate);
    } catch (err) {
      Alert.alert("Error", "Failed to edit food");
    }
  };

  const handleDeletePress = (id) => {
    Alert.alert(
      "Delete Food",
      "Are you sure you want to delete this food entirely?",
      [
        { text: "Cancel", style: "cancel" },
        { 
          text: "Delete", 
          style: "destructive",
          onPress: async () => {
            try {
              await apiClient.delete(`/kitchen/${id}`);
              fetchFoods(selectedDate);
            } catch (err) {
              Alert.alert("Error", "Failed to delete food");
            }
          }
        }
      ]
    );
  };

  const handleEntreeChange = async (id, value) => {
    try {
      await apiClient.put(`/kitchen/entree/${id}`, { entree: Number(value), date: selectedDate });
      fetchFoods(selectedDate);
    } catch (err) {
      console.error(err);
    }
  };

  const handleSoldChange = async (id, value) => {
    try {
      await apiClient.put(`/kitchen/sold/${id}`, { sold: Number(value), date: selectedDate });
      fetchFoods(selectedDate);
    } catch (err) {
      console.error(err);
    }
  };

  const isFieldLocked = (f, field) => {
    if (field === "entree") return Boolean(f.entree_locked ?? f.is_locked);
    return Boolean(f.sold_locked ?? f.is_locked);
  };

  const getPendingRequest = (foodId, field) =>
    editRequests.find(
      (r) => Number(r.product_id) === Number(foodId) && r.field === field && r.status === "PENDING"
    );

  const updateDraft = (foodId, field, value) => {
    setDrafts((prev) => ({
      ...prev,
      [foodId]: { ...(prev[foodId] || {}), [field]: value },
    }));
  };

  const getRowChanges = (f) => {
    const d = drafts[f.id];
    if (!d) return { entreeChanged: false, soldChanged: false };
    const entreeLocked = isFieldLocked(f, "entree");
    const soldLocked = isFieldLocked(f, "sold");
    const entreeChanged =
      !entreeLocked && d.entree !== "" && Number(d.entree) !== Number(f.entree ?? 0);
    const soldChanged =
      !soldLocked && d.sold !== "" && Number(d.sold) !== Number(f.sold ?? 0);
    return { entreeChanged, soldChanged, entreeVal: Number(d.entree), soldVal: Number(d.sold) };
  };

  const dirtyItems = foods
    .map((f) => ({ food: f, ...getRowChanges(f) }))
    .filter((item) => item.entreeChanged || item.soldChanged);

  const confirmAndSave = async () => {
    if (!confirmItems || confirmItems.length === 0) return;
    try {
      setSavingChanges(true);
      for (const item of confirmItems) {
        if (item.entreeChanged) {
          await apiClient.put(`/kitchen/entree/${item.food.id}`, {
            entree: item.entreeVal,
            date: selectedDate,
            lock: true,
          });
        }
        if (item.soldChanged) {
          await apiClient.put(`/kitchen/sold/${item.food.id}`, {
            sold: item.soldVal,
            date: selectedDate,
            lock: true,
          });
        }
      }
      setConfirmItems(null);
      await fetchFoods(selectedDate);
    } catch (err) {
      Alert.alert("Error", err.response?.data?.message || "Failed to save changes");
    } finally {
      setSavingChanges(false);
    }
  };

  const submitEditRequest = async () => {
    if (!editReqModal) return;
    const { food, field, currentValue, newValue } = editReqModal;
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
      await apiClient.post("/kitchen/edit-requests", {
        product_id: food.id,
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

  const renderFood = ({ item: f, index }) => {
    const opening = Number(f.opening_stock || 0);
    const entree = Number(f.entree || 0);
    const sold = Number(f.sold || 0);
    const price = Number(f.price || 0);
    const total = opening + entree;
    const closing = total - sold;
    const sales = sold * price;
    const isLow = closing < 5;
    const entreeLocked = isFieldLocked(f, "entree");
    const soldLocked = isFieldLocked(f, "sold");
    const pendingEntree = getPendingRequest(f.id, "entree");
    const pendingSold = getPendingRequest(f.id, "sold");
    const { entreeChanged, soldChanged } = getRowChanges(f);
    const rowDraft = drafts[f.id] || { entree: String(entree), sold: String(sold) };

    const renderFieldCell = (field, rawValue, locked, pendingReq, changed, draftVal) => {
      if (isAdmin) {
        return (
          <FoodInput
            value={String(rawValue)}
            onSubmit={(v) => (field === "entree" ? handleEntreeChange(f.id, v) : handleSoldChange(f.id, v))}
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
                    food: f,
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
          onChangeText={(v) => updateDraft(f.id, field, v)}
          keyboardType="numeric"
          selectTextOnFocus
        />
      );
    };

    return (
      <View style={[styles.row, isLow && styles.rowLow]}>
        <Text style={[styles.cell, styles.cellNum]}>{index + 1}</Text>
        <Text style={[styles.cell, styles.cellName]} numberOfLines={1}>{f.name}</Text>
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
                onPress={() => setConfirmItems([{ food: f, ...getRowChanges(f) }])}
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
              <TouchableOpacity onPress={() => { setEditForm(f); setEditModal(true); }} style={styles.iconBtn}>
                <Ionicons name="pencil" size={14} color="#2563EB" />
              </TouchableOpacity>
              <TouchableOpacity onPress={() => handleDeletePress(f.id)} style={styles.iconBtn}>
                <Ionicons name="trash" size={14} color="#EF4444" />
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
          { label: "Total Sales", value: fmt(totalSales), color: "#10B981" },
          { label: "Total Profit", value: fmt(totalProfit), color: "#F59E0B" },
          { label: "Stock Value", value: fmt(totalStockValue), color: "#2563EB" },
          { label: "Low Stock", value: String(lowStockFoods.length), color: "#EF4444", onPress: () => setShowLowStock(!showLowStock) },
        ].map((c, i) => (
          <TouchableOpacity key={i} style={styles.summaryCard} onPress={c.onPress} disabled={!c.onPress}>
            <Text style={styles.summaryLabel}>{c.label}</Text>
            <Text style={[styles.summaryValue, { color: c.color }]}>{c.value}</Text>
          </TouchableOpacity>
        ))}
      </View>

      {/* Stats */}
      <View style={styles.statsRow}>
        {[{ label: "Today", value: stats.day }, { label: "Week", value: stats.week }, { label: "Month", value: stats.month }, { label: "Year", value: stats.year }].map((s, i) => (
          <View key={i} style={styles.statCard}>
            <Text style={styles.statLabel}>{s.label}</Text>
            <Text style={styles.statValue}>{fmt(s.value)}</Text>
          </View>
        ))}
      </View>

      {/* Low Stock */}
      {showLowStock && lowStockFoods.length > 0 && (
        <View style={styles.lowStockPanel}>
          <Text style={styles.lowStockTitle}>Low Stock Foods</Text>
          {lowStockFoods.map((f) => (
            <View key={f.id} style={styles.lowStockRow}>
              <Text style={styles.lowStockName}>{f.name}</Text>
              <Text style={styles.lowStockQty}>{f.closing_stock}</Text>
            </View>
          ))}
        </View>
      )}

      {/* Header */}
      <View style={styles.header}>
        <Text style={styles.headerTitle}>Kitchen Management</Text>
        <View style={styles.headerRight}>
          <TouchableOpacity style={styles.arrowBtn} onPress={() => changeDate(-1)}>
            <Text style={styles.arrowText}>◀</Text>
          </TouchableOpacity>
          <Text style={styles.dateText}>{selectedDate}</Text>
          <TouchableOpacity style={styles.arrowBtn} onPress={() => changeDate(1)} disabled={selectedDate === today}>
            <Text style={[styles.arrowText, selectedDate === today && { opacity: 0.4 }]}>▶</Text>
          </TouchableOpacity>
          <ClosingCommentModal selectedDate={selectedDate} department="kitchen" />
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
          {["#", "Food", "Open", "StockIn", "Total", "Sold", "Close", "Sales", "Acts"].map((h) => (
            <Text key={h} style={styles.th}>{h}</Text>
          ))}
        </View>
        {loading ? (
          <ActivityIndicator color="#145A32" style={{ marginVertical: 20 }} />
        ) : foods.length === 0 ? (
          <Text style={styles.emptyText}>No foods for this date</Text>
        ) : (
          <FlatList data={foods} keyExtractor={(f) => String(f.id)} renderItem={renderFood} scrollEnabled={false} />
        )}
      </View>

      {/* Add Modal */}
      <Modal visible={addModal} transparent animationType="slide">
        <View style={styles.modalOverlay}>
          <View style={styles.modalCard}>
            <Text style={styles.modalTitle}>Add Food</Text>
            {[
              { label: "Food Name", key: "name", keyboard: "default" },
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
                  placeholder={f.label}
                  placeholderTextColor="#999"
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
                <View key={item.food.id} style={styles.confirmItem}>
                  <Text style={styles.confirmName}>{item.food.name}</Text>
                  {item.entreeChanged && (
                    <Text style={styles.confirmDetail}>
                      Stock In: {item.food.entree ?? 0} → {item.entreeVal} (locks Stock In)
                    </Text>
                  )}
                  {item.soldChanged && (
                    <Text style={styles.confirmDetail}>
                      Sold: {item.food.sold ?? 0} → {item.soldVal} (locks Sold)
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
                  {editReqModal.food.name} · {editReqModal.field === "entree" ? "Stock In" : "Sold"}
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
            <Text style={styles.modalTitle}>Edit Food</Text>
            {editForm && [
              { label: "Food Name", key: "name", keyboard: "default" },
              { label: "Cost Price", key: "initial_price", keyboard: "numeric" },
              { label: "Selling Price", key: "price", keyboard: "numeric" },
              { label: "Opening Stock", key: "opening_stock", keyboard: "numeric" },
            ].map((field) => (
              <View key={field.key} style={styles.inputGroup}>
                <Text style={styles.inputLabel}>{field.label}</Text>
                <TextInput
                  style={styles.input}
                  value={String(editForm[field.key] || "")}
                  onChangeText={(v) => setEditForm({ ...editForm, [field.key]: v })}
                  keyboardType={field.keyboard}
                  placeholderTextColor="#999"
                  placeholder={field.label}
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

function FoodInput({ value, onSubmit }) {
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
    padding: 14, alignItems: "center", margin: 2, elevation: 3,
  },
  summaryLabel: { fontSize: 11, color: "#6B7280", fontWeight: "600", textAlign: "center" },
  summaryValue: { fontSize: 20, fontWeight: "700", marginTop: 4 },
  statsRow: { flexDirection: "row", paddingHorizontal: 10, gap: 6, marginBottom: 10 },
  statCard: { flex: 1, backgroundColor: "#fff", borderRadius: 10, padding: 10, alignItems: "center", elevation: 2 },
  statLabel: { fontSize: 10, color: "#9CA3AF", fontWeight: "600" },
  statValue: { fontSize: 12, fontWeight: "700", color: "#1F2937", marginTop: 2 },
  lowStockPanel: { margin: 10, backgroundColor: "#fff", borderRadius: 12, overflow: "hidden", elevation: 3 },
  lowStockTitle: { backgroundColor: "#EF4444", color: "#fff", padding: 10, fontWeight: "700" },
  lowStockRow: { flexDirection: "row", justifyContent: "space-between", padding: 10, borderBottomWidth: 1, borderBottomColor: "#f0f0f0" },
  lowStockName: { fontWeight: "600" },
  lowStockQty: { color: "#EF4444", fontWeight: "700" },
  header: {
    flexDirection: "row", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", rowGap: 10,
    backgroundColor: "#fff", margin: 10, borderRadius: 12, padding: 14, elevation: 3,
  },
  headerTitle: { fontSize: 15, fontWeight: "700", color: "#1A2238" },
  headerRight: { flexDirection: "row", alignItems: "center", flexWrap: "wrap", rowGap: 8, gap: 6, flexShrink: 1 },
  arrowBtn: { backgroundColor: "#1A2238", borderRadius: 6, padding: 6 },
  arrowText: { color: "#fff", fontWeight: "700" },
  dateText: { fontWeight: "700", fontSize: 12, color: "#1A2238" },
  addBtn: { backgroundColor: "#10B981", borderRadius: 20, paddingHorizontal: 14, paddingVertical: 7, marginLeft: 6 },
  addBtnText: { color: "#fff", fontWeight: "700", fontSize: 12 },
  tableContainer: { margin: 10, backgroundColor: "#fff", borderRadius: 12, overflow: "hidden", elevation: 3 },
  tableHeader: { flexDirection: "row", backgroundColor: "#1E293B", paddingVertical: 10, paddingHorizontal: 4 },
  th: { flex: 1, color: "#fff", fontSize: 10, fontWeight: "700", textAlign: "center" },
  row: { flexDirection: "row", paddingVertical: 8, paddingHorizontal: 4, borderBottomWidth: 1, borderBottomColor: "#f0f0f0", alignItems: "center" },
  rowLow: { backgroundColor: "#FEE2E2" },
  cell: { flex: 1, fontSize: 10, textAlign: "center", color: "#333" },
  cellNum: { flex: 0.5 },
  cellName: { flex: 1.5, fontWeight: "600" },
  textDanger: { color: "#EF4444", fontWeight: "700" },
  textGreen: { color: "#10B981", fontWeight: "700" },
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
  input: { borderWidth: 1, borderColor: "#d1d5db", borderRadius: 10, paddingHorizontal: 14, paddingVertical: 10, fontSize: 14, color: "#000", backgroundColor: "#f9fafb" },
  modalBtns: { flexDirection: "row", gap: 12, marginTop: 8 },
  cancelBtn: { flex: 1, backgroundColor: "#f3f4f6", borderRadius: 10, padding: 12, alignItems: "center" },
  cancelText: { fontWeight: "700", color: "#374151" },
  confirmBtn: { flex: 1, backgroundColor: "#10B981", borderRadius: 10, padding: 12, alignItems: "center" },
  confirmText: { fontWeight: "700", color: "#fff" },
  actionCell: { flex: 1, flexDirection: "row", justifyContent: "space-around", alignItems: "center" },
  iconBtn: { padding: 4 },
});
