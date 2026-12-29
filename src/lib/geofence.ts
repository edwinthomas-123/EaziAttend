const EARTH_RADIUS_METERS = 6371000;

function toRadians(degrees: number): number {
  return (degrees * Math.PI) / 180;
}

/**
 * Computes the great-circle Haversine distance in meters between two lat/lng points.
 */
export function calculateHaversineDistanceMeters(
  lat1: number,
  lon1: number,
  lat2: number,
  lon2: number
): number {
  const dLat = toRadians(lat2 - lat1);
  const dLon = toRadians(lon2 - lon1);

  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRadians(lat1)) *
      Math.cos(toRadians(lat2)) *
      Math.sin(dLon / 2) *
      Math.sin(dLon / 2);

  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return Math.round(EARTH_RADIUS_METERS * c);
}

export interface GeofenceCheckResult {
  withinFence: boolean;
  distanceMeters: number;
  allowedRadiusMeters: number;
}

export function checkGeofence(params: {
  userLat: number;
  userLng: number;
  branchLat: number;
  branchLng: number;
  radiusMeters: number;
}): GeofenceCheckResult {
  const distanceMeters = calculateHaversineDistanceMeters(
    params.userLat,
    params.userLng,
    params.branchLat,
    params.branchLng
  );
  return {
    withinFence: distanceMeters <= params.radiusMeters,
    distanceMeters,
    allowedRadiusMeters: params.radiusMeters,
  };
}
