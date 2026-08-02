import { apiCall } from "../utils/api";

export async function getPayments() {
  const response = await apiCall("/api/payments");
  return await response.json();
}
