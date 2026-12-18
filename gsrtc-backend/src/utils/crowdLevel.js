export const crowdLevelFor = (occupancyPercentage) => {
  if (occupancyPercentage >= 100) return 'FULL';
  if (occupancyPercentage >= 70) return 'HIGH';
  if (occupancyPercentage >= 40) return 'MEDIUM';
  return 'LOW';
};

export const buildCrowdReading = (passengerCount, totalSeats) => {
  const count = Number(passengerCount);
  const seats = Number(totalSeats);
  if (!Number.isInteger(count) || count < 0 || count > 200) return { error: 'passengerCount must be a whole number between 0 and 200.' };
  if (!Number.isFinite(seats) || seats <= 0) return { error: 'Bus seat capacity is not configured.' };
  const occupancyPercentage = Math.min(100, Math.round((count / seats) * 100));
  return { passengerCount: count, occupancyPercentage, crowdLevel: crowdLevelFor(occupancyPercentage) };
};
