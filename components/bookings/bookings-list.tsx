'use client';

import { useAuth } from '@/components/auth/auth-context';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { useToast } from '@/hooks/use-toast';
import {
  CANCEL_BOOKING_MUTATION,
  CancelBookingData,
  CancelBookingVariables,
  MY_BOOKINGS_QUERY,
  MyBookingsData,
  MyBookingsVariables,
  mapGraphQLBooking,
} from '@/lib/graphql/operations';
import { getIconByName } from '@/lib/mock-data';
import { Booking, BookingType } from '@/types/booking';
import { useMutation, useQuery } from '@apollo/client/react';
import { AnimatePresence, motion } from 'framer-motion';
import { AlertTriangle, Calendar, Clock, Loader2, MapPin } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useMemo, useState } from 'react';

interface BookingsListProps {
  type: BookingType;
  onSelectBooking: (booking: Booking) => void;
}

export function BookingsList({ type, onSelectBooking }: BookingsListProps) {
  const { user } = useAuth();
  const router = useRouter();
  const { toast } = useToast();
  const [cancelingId, setCancelingId] = useState<string | null>(null);
  const isAuthenticated = Boolean(user?.id && user.id !== 'guest' && user?.sessionToken);

  const { data, loading } = useQuery<MyBookingsData, MyBookingsVariables>(MY_BOOKINGS_QUERY, {
    variables: { userId: user?.id },
    skip: !isAuthenticated,
    fetchPolicy: 'cache-and-network',
    errorPolicy: 'all',
  });

  const [cancelBooking] = useMutation<CancelBookingData, CancelBookingVariables>(CANCEL_BOOKING_MUTATION);

  const bookings = useMemo(() => {
    const rows = data?.bookings;
    if (!rows || !Array.isArray(rows)) return [];
    return rows
      .map(mapGraphQLBooking)
      .filter((b) =>
        type === 'upcoming'
          ? b.status === 'scheduled'
          : type === 'past'
          ? b.status === 'completed'
          : b.status === 'canceled'
      );
  }, [data, type]);

  const handleBookRoute = (e: React.MouseEvent, fromLocation: string, toLocation: string) => {
    e.stopPropagation();
    const params = new URLSearchParams({
      from: fromLocation,
      to: toLocation,
    });
    router.push(`/results?${params.toString()}`);
  };

  const handleCancel = async (e: React.MouseEvent, bookingId: string) => {
    e.stopPropagation();
    if (!user?.id || cancelingId) return;
    setCancelingId(bookingId);
    try {
      await cancelBooking({
        variables: { bookingId },
        update(cache, result) {
          const updated = result.data?.cancelBooking;
          if (!updated) return;
          const existing = cache.readQuery<MyBookingsData, MyBookingsVariables>({
            query: MY_BOOKINGS_QUERY,
            variables: { userId: user.id },
          });
          if (existing?.bookings) {
            cache.writeQuery<MyBookingsData, MyBookingsVariables>({
              query: MY_BOOKINGS_QUERY,
              variables: { userId: user.id },
              data: {
                bookings: existing.bookings.map((b) => (b.id === updated.id ? updated : b)),
              },
            });
          }
        },
      });
      toast({
        title: 'Booking canceled',
        description: 'Your scheduled ride has been moved to Canceled.',
      });
    } catch {
      toast({
        title: 'Could not cancel booking',
        description: 'Please try again in a moment.',
        variant: 'destructive',
      });
    } finally {
      setCancelingId(null);
    }
  };

  if (loading && !data?.bookings) {
    return (
      <div className="space-y-4">
        {[1, 2, 3].map((i) => (
          <Card key={i} className="overflow-hidden">
            <CardContent className="p-0">
              <div className="grid grid-cols-1 md:grid-cols-4">
                <div className="p-4 flex items-center justify-center">
                  <div className="h-12 w-12 rounded-full bg-muted animate-pulse" />
                </div>
                <div className="col-span-2 p-4 space-y-3">
                  <div className="w-3/4 h-4 bg-muted animate-pulse rounded" />
                  <div className="w-1/2 h-4 bg-muted animate-pulse rounded" />
                </div>
                <div className="p-4 flex flex-col justify-center items-center md:items-end space-y-2">
                  <div className="w-16 h-6 bg-muted animate-pulse rounded" />
                  <div className="w-24 h-8 bg-muted animate-pulse rounded" />
                </div>
              </div>
            </CardContent>
          </Card>
        ))}
      </div>
    );
  }

  if (bookings.length === 0) {
    return (
      <Card className="border-dashed">
        <CardContent className="p-6 flex flex-col items-center justify-center text-center space-y-4">
          <AlertTriangle className="h-10 w-10 text-muted-foreground" />
          <p className="text-muted-foreground">No {type} bookings found.</p>
          {type === 'upcoming' && (
            <Button variant="outline" onClick={() => router.push('/results')}>
              Book a Ride
            </Button>
          )}
        </CardContent>
      </Card>
    );
  }

  return (
    <AnimatePresence mode="wait">
      <motion.div
        key={type}
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        className="space-y-4"
      >
        {bookings.map((booking, index) => {
          const isCanceling = cancelingId === booking.id;
          return (
            <motion.div
              key={booking.id}
              initial={{ opacity: 0, y: 20 }}
              animate={{
                opacity: 1,
                y: 0,
                transition: { delay: index * 0.05 },
              }}
              whileHover={{ scale: 1.01 }}
              transition={{ duration: 0.2 }}
            >
              <Card
                className="overflow-hidden shadow-sm hover:shadow-md transition-shadow duration-300 cursor-pointer"
                onClick={() => onSelectBooking(booking)}
              >
                <CardContent className="p-0">
                  <div className="grid grid-cols-1 md:grid-cols-4">
                    <div className="bg-primary/5 p-4 flex items-center justify-center md:border-r border-border">
                      <div className="flex flex-col items-center text-center">
                        {getIconByName(booking.service)}
                        <div className="text-sm font-medium capitalize mt-1">
                          {booking.service} {booking.ride_type}
                        </div>
                        <div className="text-xs text-muted-foreground">{booking.distance} km</div>
                      </div>
                    </div>

                    <div className="col-span-2 p-4 space-y-3">
                      <div className="flex items-start space-x-2">
                        <MapPin className="h-4 w-4 text-muted-foreground shrink-0 mt-0.5" />
                        <div className="space-y-1 flex-1">
                          <div className="text-sm font-medium">From: {booking.from_location}</div>
                          <div className="text-sm font-medium">To: {booking.to_location}</div>
                        </div>
                      </div>

                      <div className="flex items-center space-x-2">
                        <Clock className="h-4 w-4 text-muted-foreground" />
                        <span className="text-xs">{booking.duration} min</span>
                        {booking.date && (
                          <>
                            <Calendar className="h-4 w-4 text-muted-foreground ml-2" />
                            <span className="text-xs">{booking.date}</span>
                          </>
                        )}
                        {booking.time && (
                          <span className="text-xs text-muted-foreground">{booking.time}</span>
                        )}
                      </div>
                    </div>

                    <div className="bg-card p-4 flex flex-col justify-center items-center md:items-end space-y-2 border-t md:border-t-0 md:border-l border-border">
                      <div className="text-lg font-semibold">₹{booking.price.toFixed(0)}</div>

                      {type === 'upcoming' && (
                        <Button
                          variant="outline"
                          size="sm"
                          disabled={isCanceling}
                          onClick={(e) => handleCancel(e, booking.id)}
                        >
                          {isCanceling ? (
                            <span className="flex items-center gap-1.5">
                              <Loader2 className="h-3.5 w-3.5 animate-spin" /> Canceling...
                            </span>
                          ) : (
                            'Cancel'
                          )}
                        </Button>
                      )}

                      {type === 'past' && (
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={(e) => handleBookRoute(e, booking.from_location, booking.to_location)}
                        >
                          Book Again
                        </Button>
                      )}

                      {type === 'canceled' && (
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={(e) => handleBookRoute(e, booking.from_location, booking.to_location)}
                        >
                          Rebook
                        </Button>
                      )}
                    </div>
                  </div>
                </CardContent>
              </Card>
            </motion.div>
          );
        })}
      </motion.div>
    </AnimatePresence>
  );
}
