import { apiCall } from "../utils/api";

export async function getAllTenants() {
  const response = await apiCall("/api/tenants");
  return response.json();
}

export async function getMyProfile() {
  const response = await apiCall("/api/tenants/me");
  return response.json();
}
