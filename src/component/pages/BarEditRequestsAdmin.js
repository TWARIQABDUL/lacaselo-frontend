import React, { useState, useEffect } from "react";
import axios from "axios";
import API_BASE_URL from "../../config";

function BarEditRequestsAdmin({ selectedDate }) {
  const [requests, setRequests] = useState([]);
  const [actingId, setActingId] = useState(null);

  const authHeader = () => ({
    headers: { Authorization: `Bearer ${localStorage.getItem("token")}` },
  });

  const fetchRequests = async () => {
    try {
      const res = await axios.get(`${API_BASE_URL}/bar/edit-requests`, {
        params: { status: "PENDING", date: selectedDate },
        ...authHeader(),
      });
      const list = Array.isArray(res.data) ? res.data : res.data?.requests || [];
      setRequests(list);
    } catch {
      setRequests([]);
    }
  };

  useEffect(() => {
    fetchRequests();
  }, [selectedDate]);

  const handleDecision = async (id, action) => {
    try {
      setActingId(id);
      await axios.put(`${API_BASE_URL}/bar/edit-requests/${id}/${action}`, {}, authHeader());
      await fetchRequests();
    } catch (err) {
      console.error(`Failed to ${action} request`, err);
      alert(err.response?.data?.message || `Failed to ${action} request`);
    } finally {
      setActingId(null);
    }
  };

  return (
    <div className="mt-5">
      <div className="d-flex justify-content-between align-items-center mb-3">
        <h4 className="fw-bold text-dark mb-0">
          <i className="bi bi-pencil-square text-primary me-2"></i> Bar Edit Requests
          {requests.length > 0 && (
            <span className="badge bg-warning text-dark ms-2">{requests.length}</span>
          )}
        </h4>
      </div>

      {requests.length === 0 ? (
        <div className="text-center p-4 bg-white rounded shadow-sm">
          <p className="text-muted mb-0 fst-italic">No pending bar edit requests.</p>
        </div>
      ) : (
        <div className="row g-3">
          {requests.map((r) => (
            <div key={r.id} className="col-md-6 col-lg-4">
              <div className="card border-0 shadow-sm h-100" style={{ borderRadius: "15px" }}>
                <div className="card-body">
                  <div className="d-flex justify-content-between align-items-center mb-2">
                    <span className="badge bg-primary text-uppercase">
                      {r.field === "entree" ? "Stock In" : "Sold"}
                    </span>
                    <small className="text-muted">{r.date}</small>
                  </div>
                  <h6 className="fw-bold mb-2">{r.product_name || `Product #${r.product_id}`}</h6>
                  <div className="d-flex justify-content-between mb-1">
                    <span className="text-muted">Current value</span>
                    <strong>{r.old_value}</strong>
                  </div>
                  <div className="d-flex justify-content-between mb-2">
                    <span className="text-muted">Requested value</span>
                    <strong className="text-primary">{r.new_value}</strong>
                  </div>
                  <div className="small text-muted mb-3">
                    Requested by: <strong>{r.username || r.requested_by || "Staff"}</strong>
                  </div>
                  <div className="d-flex gap-2">
                    <button
                      className="btn btn-success btn-sm flex-fill fw-bold"
                      disabled={actingId === r.id}
                      onClick={() => handleDecision(r.id, "approve")}
                    >
                      {actingId === r.id ? "..." : "Approve"}
                    </button>
                    <button
                      className="btn btn-outline-danger btn-sm flex-fill fw-bold"
                      disabled={actingId === r.id}
                      onClick={() => handleDecision(r.id, "reject")}
                    >
                      Reject
                    </button>
                  </div>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

export default BarEditRequestsAdmin;

