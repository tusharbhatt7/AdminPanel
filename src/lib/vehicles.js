// The apps have written vehicle types under several spellings over time.
const LABELS = {
    bike: 'Bike', '2w': 'Bike',
    auto: 'Auto', '3w': 'Auto',
    mini: 'Mini', hatchback: 'Hatchback', sedan: 'Sedan', suv: 'SUV', '4w': 'Cab',
    parcel: 'Parcel',
};

/** A vehicle type as people say it. An unknown one is shown as stored. */
export const vehicleLabel = (type) => LABELS[String(type ?? '').toLowerCase()] ?? (type || null);
