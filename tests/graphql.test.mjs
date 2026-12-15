import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parse } from 'graphql';
import { ApolloClient, ApolloLink, Observable, gql } from '@apollo/client';
import ts from 'typescript';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const projectRoot = path.resolve(__dirname, '..');

async function loadApolloClientModule() {
  const fullPath = path.join(projectRoot, 'lib', 'apollo-client.ts');
  const source = fs
    .readFileSync(fullPath, 'utf-8')
    .replace("from '@apollo/client'", `from '${import.meta.resolve('@apollo/client')}'`)
    .replace("from '@apollo/client/link/context'", `from '${import.meta.resolve('@apollo/client/link/context')}'`)
    .replace("import API from '@/lib/api';", "const API = 'http://localhost:8000';");
  const transpiled = ts.transpileModule(source, {
    compilerOptions: {
      module: ts.ModuleKind.ESNext,
      target: ts.ScriptTarget.ES2022,
      esModuleInterop: true,
    },
    fileName: fullPath,
  }).outputText;
  return import(`data:text/javascript;base64,${Buffer.from(transpiled, 'utf-8').toString('base64')}`);
}

const TRIP_SEARCH_DOC = gql`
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
      transitSummary {
        inChennaiCoverage
        nearestMetroOrigin {
          stationId
          name
          lines
          lat
          lon
          walkKm
          walkMin
          nextDeparture
          waitMin
          headwayMin
          isInterchange
        }
        nearestMetroDest {
          stationId
          name
          lines
          lat
          lon
          walkKm
          walkMin
          nextDeparture
          waitMin
          headwayMin
          isInterchange
        }
        metroCorridorStations {
          stationId
          name
          lines
          lat
          lon
          isInterchange
        }
        upcomingBus {
          routeNumber
          routeName
          fromStop
          toStop
          walkFromKm
          walkFromMin
          nextDeparture
          waitMin
          headwayMin
          rideMin
          fare
          stopCount
        }
        busOnly {
          mode
          label
          available
          totalEtaMin
          walkMin
          waitMin
          rideMin
          transferMin
          fare
          summary
          feederBusRoute
          transferStation
          unavailableReason
        }
        metroOnly {
          mode
          label
          available
          totalEtaMin
          walkMin
          waitMin
          rideMin
          transferMin
          fare
          summary
          feederBusRoute
          transferStation
          unavailableReason
        }
        busPlusMetro {
          mode
          label
          available
          totalEtaMin
          walkMin
          waitMin
          rideMin
          transferMin
          fare
          summary
          feederBusRoute
          transferStation
          unavailableReason
        }
        fastestPublicMode
      }
    }
  }
`;

const MY_BOOKINGS_DOC = gql`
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

const CREATE_BOOKING_DOC = gql`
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

const CANCEL_BOOKING_DOC = gql`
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

test('GraphQL: operations.ts declares valid GraphQL documents with @include directive and updated fields', () => {
  const opsSource = fs.readFileSync(path.join(projectRoot, 'lib', 'graphql', 'operations.ts'), 'utf-8');
  const matches = [...opsSource.matchAll(/gql`([\s\S]*?)`/g)];
  assert.equal(matches.length, 4, 'Expected 4 GraphQL operations in lib/graphql/operations.ts');

  for (const [, queryText] of matches) {
    const ast = parse(queryText);
    assert.equal(ast.kind, 'Document');
  }

  assert.ok(opsSource.includes('@include(if: $includePolyline)'), 'TripSearch must conditionally include polyline');
  assert.ok(opsSource.includes('transitSummary {'), 'TripSearch must include transitSummary selection set');
  assert.equal(
    /transitSummary\s*@include/.test(opsSource),
    false,
    'transitSummary must NOT be gated by @include(if: $includePolyline)'
  );
  for (const field of [
    'operator',
    'isEstimate',
    'fareNote',
    'redirectUrl',
    'redirectLabel',
    'cancelBooking',
    'inChennaiCoverage',
    'nearestMetroOrigin',
    'upcomingBus',
    'busPlusMetro',
  ]) {
    assert.ok(opsSource.includes(field), `operations.ts must include ${field}`);
  }
});

test('Apollo Client: createRideHubCache caches tripSearch + transitSummary and updates bookings on createBooking', async () => {
  const { createRideHubCache } = await loadApolloClientModule();
  assert.equal(typeof createRideHubCache, 'function');

  let tripCalls = 0;

  const mockLink = new ApolloLink((operation) => {
    return new Observable((observer) => {
      if (operation.operationName === 'TripSearch') {
        tripCalls += 1;
        const includePolyline = Boolean(operation.variables.includePolyline);
        observer.next({
          data: {
            tripSearch: {
              __typename: 'TripSearchResultType',
              route: {
                __typename: 'RouteInfoType',
                distanceKm: 16.4,
                durationMin: 28,
                isInterstate: false,
                provider: 'tomtom',
                ...(includePolyline ? { polyline: [[13.08, 80.27], [12.98, 80.16]] } : {}),
              },
              rides: [
                {
                  __typename: 'RideOptionType',
                  id: '1',
                  service: 'Uber',
                  type: 'UberX',
                  estimatedTime: 28,
                  estimatedPrice: 226.8,
                  distance: 16.4,
                  ecoFriendly: false,
                  isPublic: false,
                  operator: 'Uber Go / UberX',
                  isEstimate: true,
                  fareNote: 'Estimated fare',
                  redirectUrl: 'https://m.uber.com/ul/?action=setPickup',
                  redirectLabel: 'Book on Uber',
                },
              ],
              transitSummary: {
                __typename: 'TransitSummaryType',
                inChennaiCoverage: true,
                nearestMetroOrigin: {
                  __typename: 'MetroStationSummaryType',
                  stationId: 'CMRL_INT_CENTRAL',
                  name: 'Central Metro',
                  lines: ['Blue', 'Green'],
                  lat: 13.0815,
                  lon: 80.2728,
                  walkKm: 0.3,
                  walkMin: 4,
                  nextDeparture: '09:36 AM',
                  waitMin: 4,
                  headwayMin: 6,
                  isInterchange: true,
                },
                nearestMetroDest: {
                  __typename: 'MetroStationSummaryType',
                  stationId: 'CMRL_BLUE_25',
                  name: 'Chennai Airport',
                  lines: ['Blue'],
                  lat: 12.9808,
                  lon: 80.1636,
                  walkKm: 0.2,
                  walkMin: 2,
                  nextDeparture: '09:38 AM',
                  waitMin: 6,
                  headwayMin: 6,
                  isInterchange: false,
                },
                metroCorridorStations: [
                  {
                    __typename: 'MetroCorridorNodeType',
                    stationId: 'CMRL_INT_CENTRAL',
                    name: 'Central Metro',
                    lines: ['Blue', 'Green'],
                    lat: 13.0815,
                    lon: 80.2728,
                    isInterchange: true,
                  },
                ],
                upcomingBus: {
                  __typename: 'UpcomingBusSummaryType',
                  routeNumber: '21G',
                  routeName: 'Broadway - Tambaram',
                  fromStop: 'Central Station',
                  toStop: 'Airport',
                  walkFromKm: 0.2,
                  walkFromMin: 3,
                  nextDeparture: '09:35 AM',
                  waitMin: 5,
                  headwayMin: 12,
                  rideMin: 48,
                  fare: 20,
                  stopCount: 18,
                },
                busOnly: {
                  __typename: 'ModeEtaComparisonType',
                  mode: 'bus_only',
                  label: 'Bus Only',
                  available: true,
                  totalEtaMin: 58,
                  walkMin: 5,
                  waitMin: 5,
                  rideMin: 48,
                  transferMin: 0,
                  fare: 20,
                  summary: 'MTC 21G',
                  feederBusRoute: null,
                  transferStation: null,
                  unavailableReason: null,
                },
                metroOnly: {
                  __typename: 'ModeEtaComparisonType',
                  mode: 'metro_only',
                  label: 'Metro Only',
                  available: true,
                  totalEtaMin: 38,
                  walkMin: 6,
                  waitMin: 4,
                  rideMin: 28,
                  transferMin: 0,
                  fare: 40,
                  summary: 'CMRL Blue Line',
                  feederBusRoute: null,
                  transferStation: null,
                  unavailableReason: null,
                },
                busPlusMetro: {
                  __typename: 'ModeEtaComparisonType',
                  mode: 'bus_plus_metro',
                  label: 'Bus + Metro',
                  available: true,
                  totalEtaMin: 44,
                  walkMin: 5,
                  waitMin: 5,
                  rideMin: 29,
                  transferMin: 5,
                  fare: 45,
                  summary: 'MTC + CMRL',
                  feederBusRoute: '21G',
                  transferStation: 'Guindy',
                  unavailableReason: null,
                },
                fastestPublicMode: 'metro_only',
              },
            },
          },
        });
      } else if (operation.operationName === 'MyBookings') {
        observer.next({
          data: {
            bookings: [],
          },
        });
      } else if (operation.operationName === 'CreateBooking') {
        const input = operation.variables.input;
        observer.next({
          data: {
            createBooking: {
              __typename: 'BookingType',
              id: 'bk-900',
              ...input,
            },
          },
        });
      } else if (operation.operationName === 'CancelBooking') {
        observer.next({
          data: {
            cancelBooking: {
              __typename: 'BookingType',
              id: operation.variables.bookingId,
              userId: 'usr-1',
              fromLocation: 'Chennai Central',
              toLocation: 'Chennai Airport',
              service: 'Uber',
              rideType: 'UberX',
              price: 226.8,
              distance: 16.4,
              duration: 28,
              status: 'canceled',
            },
          },
        });
      }
      observer.complete();
    });
  });

  const client = new ApolloClient({
    link: mockLink,
    cache: createRideHubCache(),
  });

  const tripVars = {
    input: {
      fromLocation: 'Chennai Central',
      toLocation: 'Chennai Airport',
      fromLat: 13.0827,
      fromLon: 80.2707,
      toLat: 12.9816,
      toLon: 80.1637,
    },
    includePolyline: true,
  };

  // First query hits link
  const first = await client.query({ query: TRIP_SEARCH_DOC, variables: tripVars });
  assert.equal(first.data.tripSearch.route.polyline.length, 2);
  assert.equal(first.data.tripSearch.transitSummary.fastestPublicMode, 'metro_only');
  assert.equal(tripCalls, 1);

  // Second query with same input & includePolyline=false hits InMemoryCache (zero extra network calls)
  const second = await client.query({
    query: TRIP_SEARCH_DOC,
    variables: { ...tripVars, includePolyline: false },
    fetchPolicy: 'cache-first',
  });
  assert.equal(second.data.tripSearch.rides.length, 1);
  assert.equal(second.data.tripSearch.transitSummary.nearestMetroOrigin.name, 'Central Metro');
  assert.equal(second.data.tripSearch.transitSummary.busOnly.mode, 'bus_only');
  assert.equal(second.data.tripSearch.transitSummary.metroOnly.mode, 'metro_only');
  assert.equal(second.data.tripSearch.transitSummary.busPlusMetro.mode, 'bus_plus_metro');
  assert.equal(tripCalls, 1);

  // Prime bookings cache and verify optimistic/cache update after createBooking
  await client.query({ query: MY_BOOKINGS_DOC, variables: { userId: 'usr-1' } });
  await client.mutate({
    mutation: CREATE_BOOKING_DOC,
    variables: {
      input: {
        userId: 'usr-1',
        fromLocation: 'Chennai Central',
        toLocation: 'Chennai Airport',
        service: 'Uber',
        rideType: 'UberX',
        price: 226.8,
        distance: 16.4,
        duration: 28,
        status: 'scheduled',
      },
    },
    update(cache, result) {
      const created = result.data?.createBooking;
      const existing = cache.readQuery({ query: MY_BOOKINGS_DOC, variables: { userId: 'usr-1' } });
      cache.writeQuery({
        query: MY_BOOKINGS_DOC,
        variables: { userId: 'usr-1' },
        data: { bookings: [created, ...(existing?.bookings ?? [])] },
      });
    },
  });

  const cachedBookings = client.readQuery({ query: MY_BOOKINGS_DOC, variables: { userId: 'usr-1' } });
  assert.equal(cachedBookings.bookings.length, 1);
  assert.equal(cachedBookings.bookings[0].id, 'bk-900');

  // Verify cancelBooking mutation updates cached booking status
  await client.mutate({
    mutation: CANCEL_BOOKING_DOC,
    variables: { bookingId: 'bk-900' },
  });
  const afterCancel = client.readQuery({ query: MY_BOOKINGS_DOC, variables: { userId: 'usr-1' } });
  assert.equal(afterCancel.bookings[0].status, 'canceled');
});
