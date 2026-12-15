import { ApolloClient, HttpLink, InMemoryCache, from } from '@apollo/client';
import { SetContextLink } from '@apollo/client/link/context';
import API from '@/lib/api';

const STORAGE_KEY = 'ridehub_user';

interface StoredUser {
  id?: string;
  sessionToken?: string;
}

function readStoredAuthHeaders(): Record<string, string> {
  if (typeof window === 'undefined') return {};
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as StoredUser;
    const headers: Record<string, string> = {};
    if (parsed.id) headers['X-User-Id'] = parsed.id;
    if (parsed.sessionToken) headers['Authorization'] = `Bearer ${parsed.sessionToken}`;
    return headers;
  } catch {
    return {};
  }
}

export function createRideHubCache(): InMemoryCache {
  return new InMemoryCache({
    typePolicies: {
      BookingType: {
        keyFields: ['id'],
      },
      RideOptionType: {
        keyFields: false,
      },
      TripSearchResultType: {
        keyFields: false,
      },
      TransitSummaryType: {
        keyFields: false,
      },
      MetroStationSummaryType: {
        keyFields: false,
      },
      MetroCorridorNodeType: {
        keyFields: false,
      },
      UpcomingBusSummaryType: {
        keyFields: false,
      },
      ModeEtaComparisonType: {
        keyFields: false,
      },
      Query: {
        fields: {
          tripSearch: {
            keyArgs: ['input'],
          },
          bookings: {
            keyArgs: ['userId'],
            merge(_existing, incoming) {
              return incoming;
            },
          },
        },
      },
    },
  });
}

const authLink = new SetContextLink((prevContext) => {
  const authHeaders = readStoredAuthHeaders();
  return {
    headers: {
      ...prevContext.headers,
      ...authHeaders,
    },
  };
});

const httpLink = new HttpLink({
  uri: `${API}/graphql`,
  credentials: 'include',
});

export const apolloClient = new ApolloClient({
  link: from([authLink, httpLink]),
  cache: createRideHubCache(),
});
