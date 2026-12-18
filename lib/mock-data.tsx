import { NammaYatriLogo } from '@/components/logos/NammaYatriLogo';
import { OlaLogo } from '@/components/logos/OlaLogo';
import { RapidoLogo } from '@/components/logos/RapidoLogo';
import { UberLogo } from '@/components/logos/UberLogo';
import { FilterType, isAuto, isBike, isCar } from '@/lib/ride-filters';
import { Booking } from '@/types/booking';
import { Location, RideOption } from '@/types/location';
import { Bike, Bus, Car, Train, Zap } from 'lucide-react';

function getRollingExpiry(daysAhead: number): string {
  const target = new Date(Date.now() + daysAhead * 24 * 60 * 60 * 1000);
  return target.toISOString().slice(0, 10);
}

// Frequently used locations
export const popularLocations: Location[] = [
  {
    id: '1',
    name: 'Chennai Central',
    address: 'Moore Market, Park Town, Chennai',
    coordinates: { lat: 13.0827, lng: 80.2707 }
  },
  {
    id: '2',
    name: 'Chennai Airport',
    address: 'GST Road, Meenambakkam, Chennai',
    coordinates: { lat: 12.9816, lng: 80.1637 }
  },
  {
    id: '3',
    name: 'Connaught Place',
    address: 'Rajiv Chowk, New Delhi',
    coordinates: { lat: 28.6315, lng: 77.2167 }
  },
  {
    id: '4',
    name: 'MG Road Metro',
    address: 'Mahatma Gandhi Rd, Bengaluru',
    coordinates: { lat: 12.9756, lng: 77.6066 }
  },
  {
    id: '5',
    name: 'Bandra Kurla Complex',
    address: 'BKC, Mumbai',
    coordinates: { lat: 19.0653, lng: 72.8682 }
  }
];

// Available ride options (INR reference catalog)
export const rideOptions: RideOption[] = [
  {
    id: '1',
    service: 'Uber',
    type: 'UberX',
    estimatedTime: 15,
    estimatedPrice: 175,
    distance: 7.2,
    ecoFriendly: false,
    icon: 'uber'
  },
  {
    id: '2',
    service: 'Uber',
    type: 'UberXL',
    estimatedTime: 17,
    estimatedPrice: 268,
    distance: 7.2,
    ecoFriendly: false,
    icon: 'uber'
  },
  {
    id: '3',
    service: 'Ola',
    type: 'Mini',
    estimatedTime: 14,
    estimatedPrice: 158,
    distance: 7.2,
    ecoFriendly: false,
    icon: 'ola'
  },
  {
    id: '4',
    service: 'Namma Yatri',
    type: 'Auto',
    estimatedTime: 13,
    estimatedPrice: 125,
    distance: 7.2,
    ecoFriendly: false,
    icon: 'namma yatri'
  },
  {
    id: '5',
    service: 'Rapido',
    type: 'Bike',
    estimatedTime: 11,
    estimatedPrice: 73,
    distance: 7.2,
    ecoFriendly: true,
    icon: 'rapido'
  },
  {
    id: '6',
    service: 'Metro',
    type: 'Public',
    estimatedTime: 18,
    estimatedPrice: 30,
    distance: 7.2,
    ecoFriendly: true,
    icon: 'metro'
  },
  {
    id: '7',
    service: 'Bus',
    type: 'Public',
    estimatedTime: 28,
    estimatedPrice: 15,
    distance: 7.2,
    ecoFriendly: true,
    icon: 'bus'
  }
];

// Promotional offers
export const promotions = [
  {
    id: '1',
    title: '50% Off First Ride',
    description: 'New users get 50% off their first ride (up to ₹150)',
    code: 'FIRST50',
    validUntil: getRollingExpiry(45),
    image: 'https://images.pexels.com/photos/1444256/pexels-photo-1444256.jpeg?auto=compress&cs=tinysrgb&w=1260&h=750&dpr=2'
  },
  {
    id: '2',
    title: 'Weekend Special',
    description: '20% off all cab & auto rides (up to ₹75) with code WKND20',
    code: 'WKND20',
    validUntil: getRollingExpiry(30),
    image: 'https://images.pexels.com/photos/1051075/pexels-photo-1051075.jpeg?auto=compress&cs=tinysrgb&w=1260&h=750&dpr=2'
  },
  {
    id: '3',
    title: 'Eco-Friendly Discount',
    description: 'Save up to ₹50 when you choose green transit or bike options',
    code: 'GOGREEN',
    validUntil: getRollingExpiry(60),
    image: 'https://images.pexels.com/photos/3621344/pexels-photo-3621344.jpeg?auto=compress&cs=tinysrgb&w=1260&h=750&dpr=2'
  }
];

// User's recent rides
export const recentRides: Booking[] = [
  {
    id: '1',
    from_location: 'Chennai Central',
    to_location: 'T. Nagar',
    service: 'uber',
    ride_type: 'UberX',
    status: 'completed',
    date: getRollingExpiry(-2),
    time: '09:15 AM',
    price: 185,
    distance: 7.2,
    duration: 18,
    driverName: 'Karthik R.',
    driverRating: 4.8,
    vehicleDetails: 'Maruti Dzire (TN 01 AB 1234)'
  },
  {
    id: '2',
    from_location: 'Guindy',
    to_location: 'Velachery',
    service: 'ola',
    ride_type: 'Mini',
    status: 'completed',
    date: getRollingExpiry(-4),
    time: '06:30 PM',
    price: 145,
    distance: 5.8,
    duration: 15,
    driverName: 'Suresh M.',
    driverRating: 4.9,
    vehicleDetails: 'Hyundai i10 (TN 09 CD 5678)'
  },
  {
    id: '3',
    from_location: 'Egmore',
    to_location: 'Airport',
    service: 'metro',
    ride_type: 'Public',
    status: 'completed',
    date: getRollingExpiry(-5),
    time: '08:45 PM',
    price: 40,
    distance: 16.2,
    duration: 28,
  }
];

// User's bookings
export const userBookings: Booking[] = [];

// Helper function to get icon component by name (case-insensitive)
export const getIconByName = (iconName: string): JSX.Element => {
  const normalized = (iconName || '').trim().toLowerCase();
  switch (normalized) {
    case 'uber':
      return <UberLogo className="h-10 w-10" />;
    case 'ola':
      return <OlaLogo className="h-12 w-12" />;
    case 'rapido':
      return <RapidoLogo className="h-9 w-9" />;
    case 'namma yatri':
    case 'nammayatri':
      return <NammaYatriLogo className="h-11 w-24" />;
    case 'auto':
      return <Car className="h-8 w-8 text-emerald-500" />;
    case 'metro':
    case 'train':
      return <Train className="h-10 w-10 text-mode-metro" />;
    case 'bus':
      return <Bus className="h-10 w-10 text-mode-bus" />;
    case 'car-front':
    case 'car':
      return <Car className="h-8 w-8" />;
    case 'bike':
      return <Bike className="h-8 w-8" />;
    case 'zap':
      return <Zap className="h-8 w-8" />;
    default:
      return <Car className="h-8 w-8" />;
  }
};

// Helper function to filter ride options
export const filterRideOptions = (filter: FilterType): RideOption[] => {
  const toFilterable = (option: RideOption) => ({
    service: option.service,
    type: option.type,
    estimated_time: option.estimatedTime,
    estimated_price: option.estimatedPrice,
    eco_friendly: option.ecoFriendly,
    is_public: option.type.trim().toLowerCase() === 'public',
  });

  switch (filter) {
    case 'fastest':
      return [...rideOptions]
        .filter((option) => !toFilterable(option).is_public)
        .sort((a, b) => a.estimatedTime - b.estimatedTime || a.estimatedPrice - b.estimatedPrice);
    case 'cheapest':
      return [...rideOptions]
        .filter((option) => !toFilterable(option).is_public)
        .sort((a, b) => a.estimatedPrice - b.estimatedPrice || a.estimatedTime - b.estimatedTime);
    case 'eco':
      return rideOptions.filter((option) => option.ecoFriendly);
    case 'public':
      return rideOptions.filter((option) => toFilterable(option).is_public);
    case 'cars':
      return rideOptions
        .filter((option) => isCar(toFilterable(option)))
        .sort((a, b) => a.estimatedPrice - b.estimatedPrice || a.estimatedTime - b.estimatedTime);
    case 'bikes':
      return rideOptions
        .filter((option) => isBike(toFilterable(option)))
        .sort((a, b) => a.estimatedPrice - b.estimatedPrice || a.estimatedTime - b.estimatedTime);
    case 'autos':
      return rideOptions
        .filter((option) => isAuto(toFilterable(option)))
        .sort((a, b) => a.estimatedPrice - b.estimatedPrice || a.estimatedTime - b.estimatedTime);
    default:
      return rideOptions;
  }
};
