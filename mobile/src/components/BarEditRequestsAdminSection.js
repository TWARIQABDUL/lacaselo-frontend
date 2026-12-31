import React, { useState, useEffect } from "react";
import { View, Text, TouchableOpacity, StyleSheet, Alert } from "react-native";
import apiClient from "../api/apiClient";

export default function BarEditRequestsAdminSection({ title = "Bar Edit Requests", endpointPrefix = "/bar" }) {
  const [requests, setRequests] = useState([]);
  const [actingId, setActingId] = useState(null);
  const [error, setError] = useState(null);

  const fetchRequests = async () => {
    try {
      setError(null);
      const res = await apiClient.get(`${endpointPrefix}/edit-requests`, {
        params: { status: "PENDING" },
      });
      const list = Array.isArray(res.data) ? res.data : res.data?.requests || [];
      setRequests(list);
    } catch (e) {
      console.error("Failed to load bar edit requests:", e);
      setError(e.response?.data?.message || "Failed to load edit requests");
      setRequests([]);
    }
  };

  useEffect(() => {
    fetchRequests();
  }, []);

  const handleDecision = async (id, action) => {
    try {
      setActingId(id);
      await apiClient.put(`${endpointPrefix}/edit-requests/${id}/${action}`, {});
      await fetchRequests();
    } catch (e) {
      Alert.alert("Error", e.response?.data?.message || `Failed to ${action} request`);
    } finally {
      setActingId(null);
    }
  };

  return (
    <View style={styles.section}>
      <View style={styles.headerBar}>
        <View style={styles.headerLeft}>
          <Text style={styles.title}>{title}</Text>
          {requests.length > 0 && (
            <View style={styles.countBadge}>
              <Text style={styles.countText}>{requests.length}</Text>
            </View>
          )}
        </View>
        <TouchableOpacity style={styles.refreshBtn} onPress={fetchRequests}>
          <Text style={styles.refreshText}>Refresh</Text>
        </TouchableOpacity>
      </View>

      {!!error && <Text style={styles.errorText}>{error}</Text>}

      {requests.length === 0 ? (
        <View style={styles.emptyCard}>
          <Text style={styles.emptyText}>No pending edit requests.</Text>
        </View>
      ) : (
        requests.map((r) => (
          <View key={r.id} style={styles.card}>
            <View style={styles.headerRow}>
              <View style={styles.fieldBadge}>
                <Text style={styles.fieldBadgeText}>
                  {r.field === "entree" ? "STOCK IN" : "SOLD"}
                </Text>
              </View>
              <Text style={styles.dateText}>{r.date}</Text>
            </View>
            <Text style={styles.productName}>{r.product_name || `Product #${r.product_id}`}</Text>
            <View style={styles.row}>
              <Text style={styles.label}>Current value</Text>
              <Text style={styles.value}>{r.old_value}</Text>
            </View>
            <View style={styles.row}>
              <Text style={styles.label}>Requested value</Text>
              <Text style={[styles.value, styles.newValue]}>{r.new_value}</Text>
            </View>
            <Text style={styles.user}>
              Requested by: {r.username || r.requested_by || "Staff"}
            </Text>
            <View style={styles.btnRow}>
              <TouchableOpacity
                style={styles.approveBtn}
                disabled={actingId === r.id}
                onPress={() => handleDecision(r.id, "approve")}
              >
                <Text style={styles.approveText}>{actingId === r.id ? "..." : "Approve"}</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={styles.rejectBtn}
                disabled={actingId === r.id}
                onPress={() => handleDecision(r.id, "reject")}
              >
                <Text style={styles.rejectText}>Reject</Text>
              </TouchableOpacity>
            </View>
          </View>
        ))
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  section: { marginTop: 24 },
  headerBar: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginBottom: 12 },
  headerLeft: { flexDirection: "row", alignItems: "center", gap: 8 },
  title: { fontSize: 18, fontWeight: "700", color: "#1C1C1C" },
  refreshBtn: { backgroundColor: "#fff", borderWidth: 1, borderColor: "#d1d5db", borderRadius: 8, paddingHorizontal: 10, paddingVertical: 4 },
  refreshText: { fontSize: 12, fontWeight: "600", color: "#374151" },
  errorText: { color: "#dc2626", fontSize: 12, marginBottom: 8 },
  countBadge: { backgroundColor: "#fef3c7", paddingHorizontal: 8, paddingVertical: 2, borderRadius: 10 },
  countText: { color: "#92400e", fontWeight: "700", fontSize: 12 },
  emptyCard: { backgroundColor: "#fff", padding: 20, borderRadius: 16, alignItems: "center" },
  emptyText: { color: "#9ca3af", fontStyle: "italic" },
  card: {
    backgroundColor: "#fff", borderRadius: 16, padding: 16, marginBottom: 12,
    shadowColor: "#000", shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.05, shadowRadius: 6, elevation: 2,
  },
  headerRow: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginBottom: 8 },
  fieldBadge: { backgroundColor: "#dbeafe", paddingHorizontal: 8, paddingVertical: 4, borderRadius: 8 },
  fieldBadgeText: { color: "#1d4ed8", fontSize: 10, fontWeight: "700" },
  dateText: { fontSize: 12, color: "#6b7280" },
  productName: { fontSize: 15, fontWeight: "700", color: "#1f2937", marginBottom: 8 },
  row: { flexDirection: "row", justifyContent: "space-between", marginBottom: 4 },
  label: { fontSize: 13, color: "#6b7280" },
  value: { fontSize: 13, fontWeight: "700", color: "#1f2937" },
  newValue: { color: "#2563eb" },
  user: { fontSize: 12, color: "#6b7280", marginTop: 4, marginBottom: 12 },
  btnRow: { flexDirection: "row", gap: 10 },
  approveBtn: { flex: 1, backgroundColor: "#16a34a", borderRadius: 10, paddingVertical: 10, alignItems: "center" },
  approveText: { color: "#fff", fontWeight: "700", fontSize: 13 },
  rejectBtn: { flex: 1, backgroundColor: "#fee2e2", borderRadius: 10, paddingVertical: 10, alignItems: "center", borderWidth: 1, borderColor: "#fecaca" },
  rejectText: { color: "#dc2626", fontWeight: "700", fontSize: 13 },
});

