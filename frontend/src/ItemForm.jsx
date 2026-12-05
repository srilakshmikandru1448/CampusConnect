import { useState } from "react";
import API from "./api";

function ItemForm({ type, studentId, accessToken, onClose }) {
  const [itemName, setItemName] = useState("");
  const [category, setCategory] = useState("");
  const [description, setDescription] = useState("");
  const [location, setLocation] = useState("");
  const [date, setDate] = useState("");
  const [photo, setPhoto] = useState(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  function handlePhotoChange(event) {
    const selectedPhoto = event.target.files?.[0];

    if (!selectedPhoto) {
      setPhoto(null);
      return;
    }

    const allowedTypes = [
      "image/jpeg",
      "image/png",
      "image/webp",
      "image/gif",
    ];

    if (!allowedTypes.includes(selectedPhoto.type)) {
      alert("Please choose a JPG, PNG, WEBP, or GIF image.");
      event.target.value = "";
      setPhoto(null);
      return;
    }

    if (selectedPhoto.size > 5 * 1024 * 1024) {
      alert("Photo must be 5 MB or smaller.");
      event.target.value = "";
      setPhoto(null);
      return;
    }

    setPhoto(selectedPhoto);
  }

  async function handleSubmit(event) {
    event.preventDefault();

    if (!studentId || !accessToken) {
      alert("Please login before reporting an item.");
      return;
    }

    if (
      !itemName.trim() ||
      !category ||
      !description.trim() ||
      !location.trim() ||
      !date
    ) {
      alert("Please fill in all the fields.");
      return;
    }

    setIsSubmitting(true);

    const item = {
      item_name: itemName.trim(),
      category,
      description: description.trim(),
      location: location.trim(),
      date,
      item_type: type === "lost" ? "Lost" : "Found",
    };

    try {
      // First, create the report.
      const response = await fetch(`${API}/items`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${accessToken}`,
        },
        body: JSON.stringify(item),
      });

      const result = await response.json();

      if (!response.ok) {
        throw new Error(
          result.detail || "The report could not be saved."
        );
      }

      // If a photo was selected, upload it for the new report.
      if (photo) {
        const photoFormData = new FormData();
        photoFormData.append("photo", photo);

        const photoResponse = await fetch(
          `${API}/items/${result.id}/photo`,
          {
            method: "POST",
            headers: {
              Authorization: `Bearer ${accessToken}`,
            },
            body: photoFormData,
          }
        );

        const photoResult = await photoResponse.json();

        if (!photoResponse.ok) {
          alert(
            `Your report was saved, but the photo could not be uploaded: ${
              photoResult.detail || "Please try again."
            }`
          );

          onClose();
          return;
        }
      }

      alert(
        photo
          ? "Item report and photo saved successfully!"
          : "Item report saved successfully!"
      );

      // Clear form fields.
      setItemName("");
      setCategory("");
      setDescription("");
      setLocation("");
      setDate("");
      setPhoto(null);

      // Close form and refresh item list.
      onClose();
    } catch (error) {
      alert(
        error.message || "Could not save the report. Please try again."
      );

      console.error("Submission error:", error);
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <div className="form-container">
      <h2>
        Report {type === "lost" ? "Lost" : "Found"} Item
      </h2>

      <form onSubmit={handleSubmit}>
        <label>Item Name</label>
        <input
          type="text"
          value={itemName}
          onChange={(e) => setItemName(e.target.value)}
          placeholder="Example: Black wallet"
          required
        />

        <label>Category</label>
        <select
          value={category}
          onChange={(e) => setCategory(e.target.value)}
          required
        >
          <option value="">Select category</option>
          <option value="Electronics">Electronics</option>
          <option value="Books">Books</option>
          <option value="Accessories">Accessories</option>
          <option value="ID Cards">ID Cards</option>
          <option value="Other">Other</option>
        </select>

        <label>Description</label>
        <textarea
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          placeholder="Describe the item"
          required
        />

        <label>Location</label>
        <input
          type="text"
          value={location}
          onChange={(e) => setLocation(e.target.value)}
          placeholder="Example: College library"
          required
        />

        <label>Date</label>
        <input
          type="date"
          value={date}
          onChange={(e) => setDate(e.target.value)}
          required
        />

        <label>Item Photo (optional)</label>
        <input
          type="file"
          accept="image/jpeg,image/png,image/webp,image/gif"
          onChange={handlePhotoChange}
          disabled={isSubmitting}
        />

        <small>
          JPG, PNG, WEBP, or GIF. Maximum size: 5 MB.
        </small>

        {photo && (
          <div className="photo-preview">
            <p>Photo preview:</p>
            <img
              src={URL.createObjectURL(photo)}
              alt="Selected item"
              style={{
                maxWidth: "200px",
                maxHeight: "200px",
                objectFit: "contain",
              }}
            />
            <p>{photo.name}</p>
            <button
              type="button"
              className="btn btn-secondary"
              onClick={() => setPhoto(null)}
              disabled={isSubmitting}
            >
              Remove Photo
            </button>
          </div>
        )}

        <div className="form-buttons">
          <button
            type="submit"
            className="btn btn-primary"
            disabled={isSubmitting}
          >
            {isSubmitting ? "Submitting..." : "Submit Report"}
          </button>

          <button
            type="button"
            className="btn btn-secondary"
            onClick={onClose}
            disabled={isSubmitting}
          >
            Cancel
          </button>
        </div>
      </form>
    </div>
  );
}

export default ItemForm;