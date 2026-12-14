import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parse } from 'graphql';
import { ApolloClient, ApolloLink, InMemoryCache, Observable, gql } from '@apollo/client';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const projectRoot = path.resolve(__dirname, '..');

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
  for (const field of ['operator', 'isEstimate', 'fareNote', 'redirectUrl', 'redirectLabel', 'cancelBooking']) {
    assert.ok(opsSource.includes(field), `operations.ts must include ${field}`);
  }
});

test('Apollo Client: InMemoryCache caches tripSearch and updates bookings on createBooking', async () => {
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
    cache: new InMemoryCache({
      typePolicies: {
        BookingType: { keyFields: ['id'] },
        RideOptionType: { keyFields: false },
        TripSearchResultType: { keyFields: false },
        Query: {
          fields: {
            tripSearch: { keyArgs: ['input'] },
            bookings: { keyArgs: ['userId'], merge: (_e, inc) => inc },
          },
        },
      },
    }),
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
  assert.equal(tripCalls, 1);

  // Second query with same input & includePolyline=false hits InMemoryCache (zero extra network calls)
  const second = await client.query({
    query: TRIP_SEARCH_DOC,
    variables: { ...tripVars, includePolyline: false },
    fetchPolicy: 'cache-first',
  });
  assert.equal(second.data.tripSearch.rides.length, 1);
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
