import { apiCall } from "../utils/api";

export async function getAllTenants() {
  const response = await apiCall("/api/tenants");
  return response.json();
}

export async function getMyProfile() {
  const response = await apiCall("/api/tenants/me");
  return response.json();
}

// Update existing tenant
export async function updateTenant(id, tenantData) {
  const response = await apiCall(`/api/tenants/${id}`, {
    method: "PUT",
    body: JSON.stringify(tenantData),
  });

  const data = await response.json();

  if (!response.ok) {
    throw new Error(data.message || "Failed to update tenant");
  }

  return data;
}

// Delete checked-out tenant
export async function deleteTenant(id) {
  const response = await apiCall(`/api/tenants/${id}`, {
    method: "DELETE",
  });

  const data = await response.json();

  if (!response.ok) {
    throw new Error(data.message || "Failed to delete tenant");
  }

  return data;
}

// Reset tenant password
export async function resetTenantPassword(id, newPassword) {
  const response = await apiCall(`/api/tenants/${id}/reset-password`, {
    method: "POST",
    body: JSON.stringify({ newPassword }),
  });

  const data = await response.json();

  if (!response.ok) {
    throw new Error(data.message || "Failed to reset password");
  }

  return data;
}