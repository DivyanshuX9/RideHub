import { gql } from '@apollo/client';
import type { Booking } from '@/types/booking';

export interface GraphQLRouteInfo {
  distanceKm: number;
  durationMin: number;
  isInterstate: boolean;
  provider: string | null;
  polyline?: [number, number][];
}

export interface GraphQLRideOption {
  id: string;
  service: string;
  type: string;
  estimatedTime: number;
  estimatedPrice: number;
  distance: number;
  ecoFriendly: boolean;
  isPublic: boolean;
  operator: string;
  isEstimate: boolean;
  fareNote: string;
  redirectUrl: string;
  redirectLabel: string;
}

export interface GraphQLBooking {
  __typename?: 'BookingType';
  id: string;
  userId: string;
  fromLocation: string;
  toLocation: string;
  service: string;
  rideType: string;
  price: number;
  distance: number;
  duration: number;
  status: 'scheduled' | 'completed' | 'canceled' | 'in-progress';
}

export interface TripSearchVariables {
  input: {
    fromLocation: string;
    toLocation: string;
    fromLat: number | null;
    fromLon: number | null;
    toLat: number | null;
    toLon: number | null;
  };
  includePolyline: boolean;
}

export interface GraphQLBusStop {
  stopId: string;
  name: string;
  lat: number;
  lon: number;
  offsetMin: number;
}

export interface GraphQLBusRouteMatch {
  routeNumber: string;
  routeName: string;
  fromStop: string;
  toStop: string;
  walkFromKm: number;
  walkToKm: number;
  nextDeparture: string;
  waitMin: number;
  headwayMin: number;
  rideMin: number;
  fare: number;
  stopCount: number;
  isTransfer: boolean;
  transferStopName: string | null;
  stops: GraphQLBusStop[];
}

export interface TripSearchData {
  tripSearch: {
    route: GraphQLRouteInfo | null;
    rides: GraphQLRideOption[];
    busRoutes?: GraphQLBusRouteMatch[];
  };
}

export interface MyBookingsVariables {
  userId?: string;
}

export interface MyBookingsData {
  bookings: GraphQLBooking[];
}

export interface CreateBookingVariables {
  input: {
    userId: string;
    fromLocation: string;
    toLocation: string;
    service: string;
    rideType: string;
    price: number;
    distance: number;
    duration: number;
    status: string;
  };
}

export interface CreateBookingData {
  createBooking: GraphQLBooking;
}

export interface CancelBookingVariables {
  bookingId: string;
}

export interface CancelBookingData {
  cancelBooking: GraphQLBooking;
}

export const TRIP_SEARCH_QUERY = gql`
  query TripSearch($input: TripSearchInput!, $includePolyline: Boolean!) {
    tripSearch(input: $input) {
      route {
        distanceKm
        durationMin
        isInterstate
        provider
        polyline @include(if: $includePolyline)
      }
      rides {
        id
        service
        type
        estimatedTime
        estimatedPrice
        distance
        ecoFriendly
        isPublic
        operator
        isEstimate
        fareNote
        redirectUrl
        redirectLabel
      }
      busRoutes {
        routeNumber
        routeName
        fromStop
        toStop
        walkFromKm
        walkToKm
        nextDeparture
        waitMin
        headwayMin
        rideMin
        fare
        stopCount
        isTransfer
        transferStopName
        stops {
          stopId
          name
          lat
          lon
          offsetMin
        }
      }
    }
  }
`;

export const MY_BOOKINGS_QUERY = gql`
  query MyBookings($userId: String) {
    bookings(userId: $userId) {
      id
      userId
      fromLocation
      toLocation
      service
      rideType
      price
      distance
      duration
      status
    }
  }
`;

export const CREATE_BOOKING_MUTATION = gql`
  mutation CreateBooking($input: CreateBookingInput!) {
    createBooking(input: $input) {
      id
      userId
      fromLocation
      toLocation
      service
      rideType
      price
      distance
      duration
      status
    }
  }
`;

export const CANCEL_BOOKING_MUTATION = gql`
  mutation CancelBooking($bookingId: String!) {
    cancelBooking(bookingId: $bookingId) {
      id
      userId
      fromLocation
      toLocation
      service
      rideType
      price
      distance
      duration
      status
    }
  }
`;

export function mapGraphQLBooking(b: GraphQLBooking): Booking {
  return {
    id: b.id,
    user_id: b.userId,
    from_location: b.fromLocation,
    to_location: b.toLocation,
    service: b.service,
    ride_type: b.rideType,
    price: b.price,
    distance: b.distance,
    duration: b.duration,
    status: b.status,
  };
}
