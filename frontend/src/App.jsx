import { useEffect, useRef, useState } from "react";
import "./App.css";
import ItemForm from "./ItemForm";
import Auth from "./Auth";
import API from "./api";

function App() {
  const [formType, setFormType] = useState(null);
  const [items, setItems] = useState([]);
  const [error, setError] = useState("");

  const [matches, setMatches] = useState([]);
  const [loadingMatches, setLoadingMatches] = useState(false);
  const [matchError, setMatchError] = useState("");

  const [notifications, setNotifications] = useState([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [showNotifications, setShowNotifications] = useState(false);
  const [loadingNotifications, setLoadingNotifications] = useState(false);
  const [notificationError, setNotificationError] = useState("");
  const [markingRead, setMarkingRead] = useState(null);

  const [popupNotification, setPopupNotification] = useState(null);
  const notificationIdsRef = useRef(null);

  const [searchTerm, setSearchTerm] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("All");
  const [locationFilter, setLocationFilter] = useState("");
  const [typeFilter, setTypeFilter] = useState("All");
  const [sortOrder, setSortOrder] = useState("newest");

  const [showAuth, setShowAuth] = useState(false);
  const [loggedInStudent, setLoggedInStudent] = useState(null);
  const [accessToken, setAccessToken] = useState("");

  // Admin dashboard states
  const [adminStats, setAdminStats] = useState(null);
  const [adminLoading, setAdminLoading] = useState(false);
  const [adminError, setAdminError] = useState("");
  const [showAllAdminReports, setShowAllAdminReports] = useState(false);

  // Admin student management states
  const [adminStudents, setAdminStudents] = useState([]);
  const [studentsLoading, setStudentsLoading] = useState(false);
  const [studentsError, setStudentsError] = useState("");
  const [showAdminStudents, setShowAdminStudents] = useState(false);
  const [deletingStudent, setDeletingStudent] = useState(null);
  const [studentSearch, setStudentSearch] = useState("");

  const [editingItem, setEditingItem] = useState(null);
  const [editForm, setEditForm] = useState({
    item_name: "",
    category: "",
    description: "",
    location: "",
    date: "",
    item_type: "",
  });

  const [savingEdit, setSavingEdit] = useState(false);
  const [returningItem, setReturningItem] = useState(null);
  const [matchingItem, setMatchingItem] = useState(null);

  // Load all reports
  async function loadItems() {
    try {
      const response = await fetch(`${API}/items`);

      if (!response.ok) {
        throw new Error("Could not load reports.");
      }

      const data = await response.json();
      setItems(data);
      setError("");
    } catch (err) {
      setError("Could not load reports. Please check that the backend is running.");
      console.error("Loading reports error:", err);
    }
  }

  // Load admin dashboard statistics
  async function loadAdminDashboard(token = accessToken) {
    if (!token || !loggedInStudent?.is_admin) return;

    setAdminLoading(true);
    setAdminError("");

    try {
      const response = await fetch(`${API}/admin/dashboard`, {
        headers: {
          Authorization: `Bearer ${token}`,
        },
      });

      const result = await response.json();

      if (!response.ok) {
        throw new Error(result.detail || "Could not load admin dashboard.");
      }

      setAdminStats(result);
    } catch (err) {
      setAdminError(err.message || "Unable to load admin dashboard.");
      console.error("Admin dashboard error:", err);
    } finally {
      setAdminLoading(false);
    }
  }

  // Load all registered students for admin
  async function loadAdminStudents(token = accessToken) {
    if (!token || !loggedInStudent?.is_admin) return;

    setStudentsLoading(true);
    setStudentsError("");

    try {
      const response = await fetch(`${API}/admin/students`, {
        headers: {
          Authorization: `Bearer ${token}`,
        },
      });

      const result = await response.json();

      if (!response.ok) {
        throw new Error(result.detail || "Could not load students.");
      }

      setAdminStudents(Array.isArray(result) ? result : []);
    } catch (err) {
      setStudentsError(err.message || "Unable to load students.");
      console.error("Admin students error:", err);
    } finally {
      setStudentsLoading(false);
    }
  }

  // Delete student account
  async function deleteStudent(studentId, studentName) {
    if (Number(studentId) === Number(loggedInStudent?.id)) {
      alert("You cannot delete your own admin account.");
      return;
    }

    const confirmed = window.confirm(
      `Are you sure you want to permanently delete ${studentName}?\n\nTheir account, reports, and notifications will also be deleted.`
    );

    if (!confirmed) return;

    setDeletingStudent(studentId);

    try {
      const response = await fetch(
        `${API}/admin/students/${studentId}`,
        {
          method: "DELETE",
          headers: {
            Authorization: `Bearer ${accessToken}`,
          },
        }
      );

      const result = await response.json();

      if (!response.ok) {
        throw new Error(result.detail || "Could not delete student.");
      }

      alert(
        `Student deleted successfully!\nReports deleted: ${result.deleted_reports}`
      );

      await loadAdminStudents();
      await loadAdminDashboard();
      await loadItems();
      await loadMatches();
      await loadNotifications();
    } catch (err) {
      alert(err.message || "Unable to delete student.");
      console.error("Delete student error:", err);
    } finally {
      setDeletingStudent(null);
    }
  }

  // Load possible matches
  async function loadMatches(token = accessToken) {
    if (!token) {
      setMatches([]);
      return;
    }

    setLoadingMatches(true);
    setMatchError("");

    try {
      const response = await fetch(`${API}/items/matches`, {
        headers: {
          Authorization: `Bearer ${token}`,
        },
      });

      const result = await response.json();

      if (!response.ok) {
        throw new Error(result.detail || "Could not load possible matches.");
      }

      setMatches(result.matches || []);
    } catch (err) {
      setMatchError(err.message || "Unable to load possible matches.");
      console.error("Matching error:", err);
    } finally {
      setLoadingMatches(false);
    }
  }

  // Load notifications
  async function loadNotifications(token = accessToken) {
    if (!token) {
      setNotifications([]);
      setUnreadCount(0);
      notificationIdsRef.current = null;
      return;
    }

    setLoadingNotifications(true);
    setNotificationError("");

    try {
      const headers = { Authorization: `Bearer ${token}` };

      const [notificationResponse, countResponse] = await Promise.all([
        fetch(`${API}/notifications`, { headers }),
        fetch(`${API}/notifications/unread-count`, { headers }),
      ]);

      const notificationData = await notificationResponse.json();
      const countData = await countResponse.json();

      if (!notificationResponse.ok) {
        throw new Error(notificationData.detail || "Could not load notifications.");
      }

      if (!countResponse.ok) {
        throw new Error(countData.detail || "Could not load unread count.");
      }

      const latestNotifications = Array.isArray(notificationData)
        ? notificationData
        : [];

      if (notificationIdsRef.current !== null) {
        const previousIds = new Set(notificationIdsRef.current);

        const newUnread = latestNotifications.filter(
          (notification) =>
            !previousIds.has(notification.id) && !notification.is_read
        );

        if (newUnread.length > 0) {
          setPopupNotification(newUnread[0]);
        }
      }

      notificationIdsRef.current = latestNotifications.map(
        (notification) => notification.id
      );

      setNotifications(latestNotifications);
      setUnreadCount(Number(countData.unread_count || 0));
    } catch (err) {
      setNotificationError(err.message || "Unable to load notifications.");
      console.error("Notification error:", err);
    } finally {
      setLoadingNotifications(false);
    }
  }

  useEffect(() => {
    loadItems();
  }, []);

  useEffect(() => {
    if (!accessToken) {
      setNotifications([]);
      setUnreadCount(0);
      notificationIdsRef.current = null;
      return;
    }

    loadNotifications(accessToken);

    const timer = setInterval(() => {
      loadNotifications(accessToken);
    }, 15000);

    return () => clearInterval(timer);
  }, [accessToken]);

  // Refresh admin data after login
  useEffect(() => {
    if (accessToken && loggedInStudent?.is_admin) {
      loadAdminDashboard(accessToken);
      loadAdminStudents(accessToken);
    } else {
      setAdminStats(null);
      setAdminError("");
      setShowAllAdminReports(false);
      setAdminStudents([]);
      setStudentsError("");
      setShowAdminStudents(false);
    }
  }, [accessToken, loggedInStudent]);

  // Login
  function handleLogin(student, token) {
    setLoggedInStudent(student);
    setAccessToken(token);
    setShowAuth(false);

    loadItems();
    loadMatches(token);
  }

  // Logout
  function handleLogout() {
    setLoggedInStudent(null);
    setAccessToken("");
    setMatches([]);
    setMatchError("");
    setNotifications([]);
    setUnreadCount(0);
    setShowNotifications(false);
    setNotificationError("");
    setPopupNotification(null);
    notificationIdsRef.current = null;
    setAdminStats(null);
    setAdminError("");
    setShowAllAdminReports(false);
    setAdminStudents([]);
    setStudentsError("");
    setShowAdminStudents(false);
    setDeletingStudent(null);
    setStudentSearch("");
    setFormType(null);
    setEditingItem(null);
    setSearchTerm("");
    setCategoryFilter("All");
    setLocationFilter("");
    setTypeFilter("All");
    setSortOrder("newest");

    alert("You have logged out successfully!");
  }

  // Mark notification as read
  async function markNotificationRead(notificationId) {
    setMarkingRead(notificationId);

    try {
      const response = await fetch(
        `${API}/notifications/${notificationId}/read`,
        {
          method: "PATCH",
          headers: { Authorization: `Bearer ${accessToken}` },
        }
      );

      const result = await response.json();

      if (!response.ok) {
        throw new Error(result.detail || "Could not mark notification as read.");
      }

      await loadNotifications();
    } catch (err) {
      alert(err.message || "Unable to update notification.");
      console.error("Mark notification read error:", err);
    } finally {
      setMarkingRead(null);
    }
  }

  if (showAuth) {
    return (
      <Auth
        onLogin={handleLogin}
        onBack={() => setShowAuth(false)}
      />
    );
  }

  function openReportForm(type) {
    if (!loggedInStudent || !accessToken) {
      alert("Please login before reporting an item.");
      setShowAuth(true);
      return;
    }

    setFormType(type);
  }

  async function closeForm() {
    setFormType(null);
    await loadItems();
    await loadMatches();
    await loadNotifications();

    if (loggedInStudent?.is_admin) {
      await loadAdminDashboard();
      await loadAdminStudents();
    }
  }

  // Delete report
  async function deleteItem(itemId) {
    if (!window.confirm("Are you sure you want to delete this item?")) return;

    try {
      const response = await fetch(`${API}/items/${itemId}`, {
        method: "DELETE",
        headers: { Authorization: `Bearer ${accessToken}` },
      });

      const result = await response.json();

      if (!response.ok) {
        throw new Error(result.detail || "Could not delete item.");
      }

      alert("Item deleted successfully!");
      await loadItems();
      await loadMatches();
      await loadNotifications();

      if (loggedInStudent?.is_admin) {
        await loadAdminDashboard();
        await loadAdminStudents();
      }
    } catch (err) {
      alert(err.message || "Unable to delete report. The backend may restrict deletion to the report owner.");
      console.error("Delete error:", err);
    }
  }

  // Mark item as matched
  async function markItemMatched(itemId) {
    if (!window.confirm("Have you confirmed that this report has a match?")) {
      return;
    }

    setMatchingItem(itemId);

    try {
      const response = await fetch(`${API}/items/${itemId}/match`, {
        method: "PATCH",
        headers: {
          Authorization: `Bearer ${accessToken}`,
        },
      });

      const result = await response.json();

      if (!response.ok) {
        throw new Error(result.detail || "Could not mark item as matched.");
      }

      alert("Report marked as matched successfully!");

      await loadItems();
      await loadMatches();

      if (loggedInStudent?.is_admin) {
        await loadAdminDashboard();
      }
    } catch (err) {
      alert(err.message || "Unable to mark report as matched.");
      console.error("Match item error:", err);
    } finally {
      setMatchingItem(null);
    }
  }

  // Mark item returned
  async function markItemReturned(itemId) {
    if (!window.confirm("Are you sure this item has been returned?")) return;

    setReturningItem(itemId);

    try {
      const response = await fetch(`${API}/items/${itemId}/return`, {
        method: "PATCH",
        headers: { Authorization: `Bearer ${accessToken}` },
      });

      const result = await response.json();

      if (!response.ok) {
        throw new Error(result.detail || "Could not mark item as returned.");
      }

      alert("Item marked as returned successfully!");
      await loadItems();
      await loadMatches();

      if (loggedInStudent?.is_admin) {
        await loadAdminDashboard();
      }
    } catch (err) {
      alert(err.message || "Unable to mark item as returned.");
      console.error("Return item error:", err);
    } finally {
      setReturningItem(null);
    }
  }

  // Edit report
  function startEditing(item) {
    setEditingItem(item.id);

    setEditForm({
      item_name: item.item_name || "",
      category: item.category || "",
      description: item.description || "",
      location: item.location || "",
      date: item.date || "",
      item_type: item.item_type || "",
    });
  }

  function handleEditChange(e) {
    const { name, value } = e.target;

    setEditForm((previous) => ({
      ...previous,
      [name]: value,
    }));
  }

  async function saveEditedItem(itemId) {
    if (
      !editForm.item_name.trim() ||
      !editForm.category.trim() ||
      !editForm.description.trim() ||
      !editForm.location.trim() ||
      !editForm.date
    ) {
      alert("Please fill in all fields.");
      return;
    }

    setSavingEdit(true);

    try {
      const response = await fetch(`${API}/items/${itemId}`, {
        method: "PUT",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${accessToken}`,
        },
        body: JSON.stringify(editForm),
      });

      const result = await response.json();

      if (!response.ok) {
        throw new Error(result.detail || "Could not update report.");
      }

      alert("Report updated successfully!");
      setEditingItem(null);
      await loadItems();
      await loadMatches();

      if (loggedInStudent?.is_admin) {
        await loadAdminDashboard();
      }
    } catch (err) {
      alert(err.message || "Unable to edit report.");
      console.error("Edit error:", err);
    } finally {
      setSavingEdit(false);
    }
  }

  // Search and filters
  const filteredItems = items.filter((item) => {
    const name = (item.item_name || "").toLowerCase();
    const category = (item.category || "").toLowerCase();
    const location = (item.location || "").toLowerCase();

    return (
      name.includes(searchTerm.trim().toLowerCase()) &&
      (categoryFilter === "All" ||
        category === categoryFilter.toLowerCase()) &&
      location.includes(locationFilter.trim().toLowerCase()) &&
      (typeFilter === "All" || item.item_type === typeFilter)
    );
  });

  const categories = [
    ...new Set(items.map((item) => item.category).filter(Boolean)),
  ].sort();

  const sortedItems = [...filteredItems].sort((a, b) => {
    if (sortOrder === "newest") return new Date(b.date) - new Date(a.date);
    if (sortOrder === "oldest") return new Date(a.date) - new Date(b.date);
    if (sortOrder === "az") return (a.item_name || "").localeCompare(b.item_name || "");
    if (sortOrder === "za") return (b.item_name || "").localeCompare(a.item_name || "");
    return 0;
  });

  function clearFilters() {
    setSearchTerm("");
    setCategoryFilter("All");
    setLocationFilter("");
    setTypeFilter("All");
    setSortOrder("newest");
  }

  const lostItems = sortedItems.filter(
    (item) => item.item_type === "Lost" && item.status !== "Returned"
  );

  const foundItems = sortedItems.filter(
    (item) => item.item_type === "Found" && item.status !== "Returned"
  );

  const myItems = sortedItems.filter(
    (item) =>
      loggedInStudent &&
      Number(item.student_id) === Number(loggedInStudent.id)
  );

  const returnedItems = sortedItems.filter(
    (item) => item.status === "Returned"
  );

  const totalItems = items.length;

  const totalLostItems = items.filter(
    (item) => item.item_type === "Lost" && item.status !== "Returned"
  ).length;

  const totalFoundItems = items.filter(
    (item) => item.item_type === "Found" && item.status !== "Returned"
  ).length;

  const totalMyItems = items.filter(
    (item) =>
      loggedInStudent &&
      Number(item.student_id) === Number(loggedInStudent.id)
  ).length;

  const totalReturnedItems = items.filter(
    (item) => item.status === "Returned"
  ).length;

  // Notification dropdown
  function renderNotifications() {
    return (
      <div style={{
        position: "absolute",
        top: "45px",
        right: 0,
        width: "320px",
        maxWidth: "85vw",
        maxHeight: "400px",
        overflowY: "auto",
        background: "#ffffff",
        color: "#222222",
        border: "1px solid #dddddd",
        borderRadius: "10px",
        boxShadow: "0 4px 15px rgba(0,0,0,0.15)",
        padding: "15px",
        zIndex: 1000,
      }}>
        <div style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          gap: "10px",
        }}>
          <h3 style={{ margin: 0 }}>Notifications</h3>
          <button
            type="button"
            onClick={() => loadNotifications()}
            disabled={loadingNotifications}
          >
            {loadingNotifications ? "Loading..." : "Refresh"}
          </button>
        </div>

        <p>Unread notifications: <strong>{unreadCount}</strong></p>

        {notificationError && (
          <p style={{ color: "red" }}>{notificationError}</p>
        )}

        {loadingNotifications && notifications.length === 0 ? (
          <p>Loading notifications...</p>
        ) : notifications.length === 0 ? (
          <p>No notifications yet.</p>
        ) : (
          notifications.map((notification) => (
            <div
              key={notification.id}
              style={{
                padding: "12px",
                marginTop: "10px",
                borderRadius: "8px",
                background: notification.is_read ? "#f4f4f4" : "#eaf3ff",
                borderLeft: notification.is_read
                  ? "4px solid #cccccc"
                  : "4px solid #2878d0",
              }}
            >
              <p>{notification.message}</p>
              <p style={{ fontSize: "12px", color: "#666" }}>
                {notification.created_at
                  ? new Date(notification.created_at).toLocaleString()
                  : ""}
              </p>

              {notification.is_read ? (
                <span style={{ color: "green" }}>Read</span>
              ) : (
                <button
                  onClick={() => markNotificationRead(notification.id)}
                  disabled={markingRead === notification.id}
                >
                  {markingRead === notification.id
                    ? "Updating..."
                    : "Mark as Read"}
                </button>
              )}
            </div>
          ))
        )}
      </div>
    );
  }

  // Report cards
  function renderItems(itemList, adminView = false) {
    if (itemList.length === 0) {
      return <p>No reports found.</p>;
    }

    return (
      <div className="items-grid">
        {itemList.map((item) => {
          const isMyItem =
            loggedInStudent &&
            Number(item.student_id) === Number(loggedInStudent.id);

          const isEditing = editingItem === item.id;
          const isReturned = item.status === "Returned";
          const isMatched = item.status === "Matched";

          return (
            <article className="item-card" key={item.id}>
              {adminView && (
                <p style={{
                  background: "#eaf0ff",
                  padding: "7px",
                  borderRadius: "6px",
                }}>
                  <strong>Report ID:</strong> {item.id}
                  {item.student_id != null && (
                    <> | <strong>Student ID:</strong> {item.student_id}</>
                  )}
                </p>
              )}

              {isEditing ? (
                <div className="edit-form">
                  <h3>Edit Report</h3>

                  <label>Item Name</label>
                  <input
                    name="item_name"
                    value={editForm.item_name}
                    onChange={handleEditChange}
                  />

                  <label>Category</label>
                  <input
                    name="category"
                    value={editForm.category}
                    onChange={handleEditChange}
                  />

                  <label>Description</label>
                  <textarea
                    name="description"
                    value={editForm.description}
                    onChange={handleEditChange}
                  />

                  <label>Location</label>
                  <input
                    name="location"
                    value={editForm.location}
                    onChange={handleEditChange}
                  />

                  <label>Date</label>
                  <input
                    type="date"
                    name="date"
                    value={editForm.date}
                    onChange={handleEditChange}
                  />

                  <div className="edit-buttons">
                    <button
                      onClick={() => saveEditedItem(item.id)}
                      disabled={savingEdit}
                    >
                      {savingEdit ? "Saving..." : "Save Changes"}
                    </button>

                    <button
                      onClick={() => setEditingItem(null)}
                      disabled={savingEdit}
                    >
                      Cancel
                    </button>
                  </div>
                </div>
              ) : (
                <>
                  {item.image_path && (
                    <img
                      src={`${API}${item.image_path}`}
                      alt={item.item_name || "Reported item"}
                      style={{
                        display: "block",
                        width: "100%",
                        maxHeight: "220px",
                        objectFit: "contain",
                        borderRadius: "8px",
                        marginBottom: "12px",
                        background: "#f5f5f5",
                      }}
                    />
                  )}

                  <div className="item-card-heading">
                    <h3>{item.item_name}</h3>
                    <span className={
                      isReturned
                        ? "item-status returned-status"
                        : isMatched
                        ? "item-status matched-status"
                        : "item-status active-status"
                    }>
                      {isReturned ? "Returned" : isMatched ? "Matched" : "Active"}
                    </span>
                  </div>

                  <p><strong>Category:</strong> {item.category}</p>
                  <p><strong>Description:</strong> {item.description}</p>
                  <p><strong>Location:</strong> {item.location}</p>
                  <p><strong>Date:</strong> {item.date}</p>
                  <p><strong>Type:</strong> {item.item_type}</p>

                  {isMyItem && (
                    <div className="item-actions">
                      {!isReturned && (
                        <>
                          {!isMatched && (
                            <button
                              className="edit-btn"
                              onClick={() => startEditing(item)}
                            >
                              Edit
                            </button>
                          )}

                          {!isMatched && (
                            <button
                              className="edit-btn"
                              onClick={() => markItemMatched(item.id)}
                              disabled={matchingItem === item.id}
                            >
                              {matchingItem === item.id
                                ? "Updating..."
                                : "Mark as Matched"}
                            </button>
                          )}

                          <button
                            className="return-btn"
                            onClick={() => markItemReturned(item.id)}
                            disabled={returningItem === item.id}
                          >
                            {returningItem === item.id
                              ? "Updating..."
                              : "Mark as Returned"}
                          </button>
                        </>
                      )}

                      <button
                        className="delete-btn"
                        onClick={() => deleteItem(item.id)}
                      >
                        Delete
                      </button>
                    </div>
                  )}

                  {adminView && loggedInStudent?.is_admin && !isMyItem && (
                    <div className="item-actions">
                      <button
                        className="delete-btn"
                        onClick={() => deleteItem(item.id)}
                      >
                        Delete Report
                      </button>
                    </div>
                  )}
                </>
              )}
            </article>
          );
        })}
      </div>
    );
  }

  // Possible matches
  function renderMatches() {
    if (loadingMatches) return <p>Checking for possible matches...</p>;

    if (matchError) {
      return (
        <p>
          {matchError}{" "}
          <button className="edit-btn" onClick={() => loadMatches()}>
            Try Again
          </button>
        </p>
      );
    }

    if (matches.length === 0) {
      return (
        <p>
          No possible matches found yet. We will check again when new Lost
          or Found reports are submitted.
        </p>
      );
    }

    return (
      <div className="items-grid">
        {matches.map((match) => {
          const reported = match.reported_item;
          const possible = match.possible_match;
          const contact = match.contact_student;

          const emailSubject = encodeURIComponent(
            `CampusConnect - ${possible.item_name} matching report`
          );

          const emailBody = encodeURIComponent(
            `Hello ${contact?.full_name || "Student"},\n\nI found a possible match for my ${reported.item_type} report of ${reported.item_name} on CampusConnect.\n\nCould we connect to verify the item?\n\nThank you.`
          );

          return (
            <article className="item-card" key={`${reported.id}-${possible.id}`}>
              <h3>Possible Match Found!</h3>
              <p><strong>Your report:</strong> {reported.item_name}</p>
              <p><strong>Report type:</strong> {reported.item_type}</p>
              <p><strong>Category:</strong> {reported.category}</p>

              <hr />

              <p><strong>Other student's report:</strong> {possible.item_name}</p>
              <p><strong>Report type:</strong> {possible.item_type}</p>
              <p><strong>Category:</strong> {possible.category}</p>
              <p><strong>Location:</strong> {possible.location}</p>
              <p><strong>Date:</strong> {possible.date}</p>
              <p><strong>Description:</strong> {possible.description}</p>

              <hr />

              <h3>Contact Student</h3>

              {contact ? (
                <>
                  <p><strong>Name:</strong> {contact.full_name}</p>
                  <p><strong>Email:</strong> {contact.email}</p>
                  <a
                    className="edit-btn"
                    href={`mailto:${contact.email}?subject=${emailSubject}&body=${emailBody}`}
                    style={{
                      display: "inline-block",
                      textDecoration: "none",
                      marginTop: "10px",
                    }}
                  >
                    Contact Student
                  </a>
                </>
              ) : (
                <p>Contact details are not available.</p>
              )}
            </article>
          );
        })}
      </div>
    );
  }

  // Admin student list, with search by ID, name, or email
  function renderAdminStudents() {
    if (studentsLoading) {
      return <p>Loading registered students...</p>;
    }

    if (studentsError) {
      return (
        <p style={{ color: "red" }}>
          {studentsError}
        </p>
      );
    }

    if (adminStudents.length === 0) {
      return <p>No registered students found.</p>;
    }

    const normalizedStudentSearch = studentSearch.trim().toLowerCase();

    const filteredAdminStudents = adminStudents.filter((student) => {
      const id = String(student.id ?? "").toLowerCase();
      const name = (student.full_name || "").toLowerCase();
      const email = (student.email || "").toLowerCase();

      return (
        id.includes(normalizedStudentSearch) ||
        name.includes(normalizedStudentSearch) ||
        email.includes(normalizedStudentSearch)
      );
    });

    return (
      <div style={{ overflowX: "auto", marginTop: "15px" }}>
        <input
          type="text"
          placeholder="Search students by ID, name, or email..."
          value={studentSearch}
          onChange={(e) => setStudentSearch(e.target.value)}
          style={{
            width: "100%",
            maxWidth: "450px",
            padding: "10px",
            marginBottom: "15px",
            border: "1px solid #ccc",
            borderRadius: "6px",
            boxSizing: "border-box",
          }}
        />

        <table style={{
          width: "100%",
          borderCollapse: "collapse",
          background: "white",
          color: "#222",
        }}>
          <thead>
            <tr style={{ background: "#eaf0ff" }}>
              <th style={studentCellStyle}>Student ID</th>
              <th style={studentCellStyle}>Full Name</th>
              <th style={studentCellStyle}>Email</th>
              <th style={studentCellStyle}>Role</th>
              <th style={studentCellStyle}>Total Reports</th>
              <th style={studentCellStyle}>Action</th>
            </tr>
          </thead>

          <tbody>
            {filteredAdminStudents.length > 0 ? (
              filteredAdminStudents.map((student) => (
                <tr key={student.id}>
                  <td style={studentCellStyle}>{student.id}</td>
                  <td style={studentCellStyle}>{student.full_name}</td>
                  <td style={studentCellStyle}>{student.email}</td>
                  <td style={studentCellStyle}>
                    <span style={{
                      display: "inline-block",
                      padding: "5px 10px",
                      borderRadius: "15px",
                      color: student.is_admin ? "#155724" : "#174a75",
                      background: student.is_admin ? "#d4edda" : "#dceeff",
                      fontWeight: "bold",
                    }}>
                      {student.is_admin ? "Admin" : "Student"}
                    </span>
                  </td>
                  <td style={studentCellStyle}>{student.total_reports}</td>
                  <td style={studentCellStyle}>
                    {!student.is_admin && (
                      <button
                        className="delete-btn"
                        onClick={() => deleteStudent(student.id, student.full_name)}
                        disabled={deletingStudent === student.id}
                      >
                        {deletingStudent === student.id
                          ? "Deleting..."
                          : "Delete Student"}
                      </button>
                    )}
                  </td>
                </tr>
              ))
            ) : (
              <tr>
                <td style={studentCellStyle} colSpan={6}>
                  No students match your search.
                </td>
              </tr>
            )}
          </tbody>
        </table>

        <p>
          Showing <strong>{filteredAdminStudents.length}</strong> of{" "}
          <strong>{adminStudents.length}</strong> registered students.
        </p>
      </div>
    );
  }

  return (
    <div>
      {/* New notification popup */}
      {popupNotification && (
        <div style={{
          position: "fixed",
          top: "20px",
          right: "20px",
          width: "320px",
          maxWidth: "calc(100vw - 40px)",
          background: "#ffffff",
          color: "#222222",
          border: "1px solid #d8e5f5",
          borderLeft: "5px solid #2878d0",
          borderRadius: "12px",
          boxShadow: "0 8px 25px rgba(0,0,0,0.2)",
          padding: "18px",
          zIndex: 2000,
        }}>
          <div style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
          }}>
            <strong style={{ color: "#2878d0" }}>
              New CampusConnect Notification
            </strong>

            <button
              onClick={() => setPopupNotification(null)}
              aria-label="Close notification"
            >
              ×
            </button>
          </div>

          <p>{popupNotification.message}</p>

          <button
            onClick={() => {
              setPopupNotification(null);
              setShowNotifications(true);
            }}
          >
            View Notifications
          </button>
        </div>
      )}

      {/* Navigation */}
      <nav className="navbar">
        <div className="logo">CampusConnect</div>

        <div className="nav-links">
          <a href="#">Home</a>
          <a href="#dashboard">Dashboard</a>
          <a href="#lost-items">Lost Items</a>
          <a href="#found-items">Found Items</a>
          <a href="#possible-matches">Possible Matches</a>
          <a href="#returned-items">Returned Items</a>

          {loggedInStudent ? (
            <>
              <a href="#my-reports">My Reports</a>

              {loggedInStudent.is_admin && (
                <a href="#admin-dashboard">Admin</a>
              )}

              <span>Welcome, {loggedInStudent.full_name}</span>

              <div style={{ position: "relative", display: "inline-block" }}>
                <button
                  type="button"
                  onClick={() => {
                    setShowNotifications((previous) => !previous);
                    loadNotifications();
                  }}
                  title="Notifications"
                >
                  🔔
                  {unreadCount > 0 && (
                    <span style={{
                      position: "absolute",
                      top: "-7px",
                      right: "-7px",
                      background: "#e53935",
                      color: "white",
                      borderRadius: "50%",
                      minWidth: "19px",
                      height: "19px",
                      padding: "1px",
                      fontSize: "11px",
                      display: "flex",
                      justifyContent: "center",
                      alignItems: "center",
                    }}>
                      {unreadCount > 99 ? "99+" : unreadCount}
                    </span>
                  )}
                </button>

                {showNotifications && renderNotifications()}
              </div>

              <button onClick={handleLogout}>Logout</button>
            </>
          ) : (
            <button onClick={() => setShowAuth(true)}>
              Login / Register
            </button>
          )}
        </div>
      </nav>

      {/* Home */}
      <section className="hero">
        <h1>CampusConnect</h1>
        <p>Smart Lost &amp; Found Platform</p>
        <h2>Have you lost something on campus?</h2>
        <p>
          Report lost or found items and help return belongings to their owners.
        </p>

        <div className="buttons">
          <button
            className="btn btn-primary"
            onClick={() => openReportForm("lost")}
          >
            Report Lost Item
          </button>

          <button
            className="btn btn-secondary"
            onClick={() => openReportForm("found")}
          >
            Report Found Item
          </button>
        </div>
      </section>

      {formType !== null && (
        <ItemForm
          type={formType}
          studentId={loggedInStudent?.id}
          accessToken={accessToken}
          onClose={closeForm}
        />
      )}

      {/* Student Dashboard */}
      <section id="dashboard" className="reports-container">
        <h2>Dashboard Overview</h2>

        <div className="dashboard-cards">
          <div className="dashboard-card">
            <h3>Total Reports</h3>
            <p>{totalItems}</p>
          </div>

          <div className="dashboard-card">
            <h3>Lost Items</h3>
            <p>{totalLostItems}</p>
          </div>

          <div className="dashboard-card">
            <h3>Found Items</h3>
            <p>{totalFoundItems}</p>
          </div>

          <div className="dashboard-card">
            <h3>My Reports</h3>
            <p>{loggedInStudent ? totalMyItems : "Login required"}</p>
          </div>

          <div className="dashboard-card">
            <h3>Returned Items</h3>
            <p>{totalReturnedItems}</p>
          </div>

          <div className="dashboard-card">
            <h3>Possible Matches</h3>
            <p>{loggedInStudent ? matches.length : "Login required"}</p>
          </div>
        </div>
      </section>

      {/* Admin Dashboard */}
      {loggedInStudent?.is_admin && (
        <section
          id="admin-dashboard"
          className="reports-container"
          style={{
            marginTop: "30px",
            padding: "25px",
            background: "#f4f6fb",
            borderRadius: "12px",
          }}
        >
          <h2>Admin Dashboard</h2>
          <p>
            Welcome, Administrator. Here is the overall CampusConnect summary.
          </p>

          {adminLoading && <p>Loading admin statistics...</p>}

          {adminError && (
            <p style={{ color: "red" }}>{adminError}</p>
          )}

          {adminStats && (
            <div className="dashboard-cards">
              <div className="dashboard-card">
                <h3>Total Reports</h3>
                <p>{adminStats.total_reports}</p>
              </div>

              <div className="dashboard-card">
                <h3>Lost Reports</h3>
                <p>{adminStats.lost_reports}</p>
              </div>

              <div className="dashboard-card">
                <h3>Found Reports</h3>
                <p>{adminStats.found_reports}</p>
              </div>

              <div className="dashboard-card">
                <h3>Matched Reports</h3>
                <p>{adminStats.matched_reports ?? 0}</p>
              </div>

              <div className="dashboard-card">
                <h3>Returned Reports</h3>
                <p>{adminStats.returned_reports}</p>
              </div>

              <div className="dashboard-card">
                <h3>Total Students</h3>
                <p>{adminStats.total_students}</p>
              </div>

              <div className="dashboard-card">
                <h3>Total Notifications</h3>
                <p>{adminStats.total_notifications}</p>
              </div>
            </div>
          )}

          <button
            type="button"
            onClick={() => loadAdminDashboard()}
            disabled={adminLoading}
            style={{ marginTop: "15px" }}
          >
            {adminLoading ? "Refreshing..." : "Refresh Admin Dashboard"}
          </button>

          <hr style={{ margin: "25px 0" }} />

          {/* Admin Report Management */}
          <div>
            <h2>Report Management</h2>
            <p>View all Lost and Found reports submitted by students.</p>

            <div style={{
              display: "flex",
              flexWrap: "wrap",
              gap: "10px",
              alignItems: "center",
            }}>
              <button
                type="button"
                onClick={() => {
                  setShowAllAdminReports((previous) => !previous);
                  loadItems();
                }}
              >
                {showAllAdminReports
                  ? "Hide All Reports"
                  : "View All Student Reports"}
              </button>

              <button
                type="button"
                onClick={async () => {
                  await loadItems();
                  await loadAdminDashboard();
                }}
              >
                Refresh Reports
              </button>
            </div>

            {showAllAdminReports && (
              <div style={{ marginTop: "20px" }}>
                <h3>All Student Reports ({items.length})</h3>
                {renderItems(items, true)}
              </div>
            )}
          </div>

          <hr style={{ margin: "25px 0" }} />

          {/* Admin Student Management */}
          <div>
            <h2>Student Management</h2>
            <p>
              View all registered students and the number of reports submitted
              by each student.
            </p>

            <div style={{
              display: "flex",
              flexWrap: "wrap",
              gap: "10px",
              alignItems: "center",
            }}>
              <button
                type="button"
                onClick={() => {
                  const nextValue = !showAdminStudents;
                  setShowAdminStudents(nextValue);

                  if (nextValue) {
                    loadAdminStudents();
                  }
                }}
              >
                {showAdminStudents
                  ? "Hide Students"
                  : "View All Students"}
              </button>

              <button
                type="button"
                onClick={() => loadAdminStudents()}
                disabled={studentsLoading}
              >
                {studentsLoading ? "Refreshing..." : "Refresh Students"}
              </button>
            </div>

            {showAdminStudents && (
              <div style={{ marginTop: "20px" }}>
                <h3>Registered Students</h3>
                {renderAdminStudents()}
              </div>
            )}
          </div>
        </section>
      )}

      {/* Reports */}
      <main className="reports-container">
        {error && <p>{error}</p>}

        <div className="search-container">
          <h2>Find Your Items</h2>

          <input
            type="text"
            placeholder="Search items by name..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
          />

          <div className="filter-container">
            <select
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value)}
            >
              <option value="All">All Categories</option>
              {categories.map((category) => (
                <option key={category} value={category}>
                  {category}
                </option>
              ))}
            </select>

            <select
              value={typeFilter}
              onChange={(e) => setTypeFilter(e.target.value)}
            >
              <option value="All">Lost &amp; Found</option>
              <option value="Lost">Lost Items</option>
              <option value="Found">Found Items</option>
            </select>

            <input
              type="text"
              placeholder="Search by location..."
              value={locationFilter}
              onChange={(e) => setLocationFilter(e.target.value)}
            />

            <select
              value={sortOrder}
              onChange={(e) => setSortOrder(e.target.value)}
            >
              <option value="newest">Newest First</option>
              <option value="oldest">Oldest First</option>
              <option value="az">Name (A-Z)</option>
              <option value="za">Name (Z-A)</option>
            </select>

            <button
              type="button"
              onClick={clearFilters}
              className="clear-filter-btn"
            >
              Clear Filters
            </button>
          </div>
        </div>

        <section id="lost-items" className="reports-section">
          <h2>Lost Items</h2>
          {renderItems(lostItems)}
        </section>

        <section id="found-items" className="reports-section">
          <h2>Found Items</h2>
          {renderItems(foundItems)}
        </section>

        {loggedInStudent && (
          <section id="possible-matches" className="reports-section">
            <h2>Possible Lost &amp; Found Matches</h2>
            <p>
              We compare your active reports with reports from other students.
            </p>

            <button
              className="edit-btn"
              onClick={() => loadMatches()}
              disabled={loadingMatches}
            >
              {loadingMatches ? "Checking..." : "Refresh Matches"}
            </button>

            {renderMatches()}
          </section>
        )}

        <section id="returned-items" className="reports-section">
          <h2>Returned Items</h2>
          {renderItems(returnedItems)}
        </section>

        {loggedInStudent && (
          <section id="my-reports" className="reports-section">
            <h2>My Reports</h2>
            {renderItems(myItems)}
          </section>
        )}
      </main>
    </div>
  );
}

// Shared table cell styling
const studentCellStyle = {
  border: "1px solid #dddddd",
  padding: "12px",
  textAlign: "left",
};

export default App;