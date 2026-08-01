import { useState, useEffect } from "react";

export function useDashboardData(currentUser) {
  const [stats, setStats] = useState({
    totalTenants: 0,
    occupiedRooms: 0,
    totalRooms: 0,
    unpaidTenantsCount: 0,
    paidTenantsCount: 0,
    totalRevenueCollected: 0,
    totalRevenuePending: 0,
  });
  const defaultFoodSummary = {
    total: 0,
    breakfast: { eating: 0, leave: 0 },
    lunch: { eating: 0, leave: 0 },
    dinner: { eating: 0, leave: 0 },
  };

  const [foodSummary, setFoodSummary] = useState(defaultFoodSummary);
  const [recentPayments, setRecentPayments] = useState([]);
  const [activeGrievances, setActiveGrievances] = useState([]);
  const [todayMenu, setTodayMenu] = useState(null);
  const [tenantProfile, setTenantProfile] = useState(null);
  const [activeSOS, setActiveSOS] = useState(null);

  return {
    stats,
    setStats,

    foodSummary,
    setFoodSummary,

    recentPayments,
    setRecentPayments,

    activeGrievances,
    setActiveGrievances,

    todayMenu,
    setTodayMenu,

    tenantProfile,
    setTenantProfile,

    activeSOS,
    setActiveSOS,
  };
}
