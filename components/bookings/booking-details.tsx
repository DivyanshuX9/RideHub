'use client';

import { useAuth } from '@/components/auth/auth-context';
import { Button } from '@/components/ui/button';
import { useToast } from '@/hooks/use-toast';
import {
  CANCEL_BOOKING_MUTATION,
  CancelBookingData,
  CancelBookingVariables,
  MY_BOOKINGS_QUERY,
  MyBookingsData,
  MyBookingsVariables,
} from '@/lib/graphql/operations';
import { getIconByName } from '@/lib/mock-data';
import { Booking } from '@/types/booking';
import { useMutation } from '@apollo/client/react';
import { motion } from 'framer-motion';
import { Calendar, Car, Clock, Loader2, MapPin, Star, User, X } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useState } from 'react';

interface BookingDetailsProps {
  booking: Booking;
  onClose: () => void;
}

export function BookingDetails({ booking, onClose }: BookingDetailsProps) {
  const { user } = useAuth();
  const router = useRouter();
  const { toast } = useToast();
  const [canceling, setCanceling] = useState(false);
  const [cancelBooking] = useMutation<CancelBookingData, CancelBookingVariables>(CANCEL_BOOKING_MUTATION);

  const handleBookRoute = () => {
    const params = new URLSearchParams({
      from: booking.from_location,
      to: booking.to_location,
    });
    onClose();
    router.push(`/results?${params.toString()}`);
  };

  const handleCancel = async () => {
    if (!user?.id || canceling) return;
    setCanceling(true);
    try {
      await cancelBooking({
        variables: { bookingId: booking.id },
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
        description: 'Your scheduled ride has been canceled.',
      });
      onClose();
    } catch {
      toast({
        title: 'Could not cancel booking',
        description: 'Please try again in a moment.',
        variant: 'destructive',
      });
    } finally {
      setCanceling(false);
    }
  };

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-background/80 backdrop-blur-sm"
      onClick={onClose}
    >
      <motion.div
        initial={{ scale: 0.9, opacity: 0 }}
        animate={{ scale: 1, opacity: 1 }}
        exit={{ scale: 0.9, opacity: 0 }}
        transition={{ type: 'spring', stiffness: 300, damping: 25 }}
        className="bg-card shadow-lg rounded-lg border overflow-hidden w-full max-w-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between p-4 border-b">
          <div className="flex items-center space-x-2">
            {getIconByName(booking.service)}
            <h2 className="text-lg font-semibold capitalize">
              {booking.service} {booking.ride_type} {booking.status === 'scheduled' ? 'Booking' : 'Ride'}
            </h2>
          </div>
          <Button variant="ghost" size="icon" onClick={onClose}>
            <X className="h-5 w-5" />
          </Button>
        </div>

        <div className="p-6 space-y-6">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div className="space-y-4">
              <div className="space-y-2">
                <div className="text-sm text-muted-foreground">From</div>
                <div className="flex items-start space-x-2">
                  <MapPin className="h-5 w-5 text-primary shrink-0 mt-0.5" />
                  <span className="font-medium">{booking.from_location}</span>
                </div>
              </div>
              <div className="space-y-2">
                <div className="text-sm text-muted-foreground">To</div>
                <div className="flex items-start space-x-2">
                  <MapPin className="h-5 w-5 text-primary shrink-0 mt-0.5" />
                  <span className="font-medium">{booking.to_location}</span>
                </div>
              </div>
            </div>

            <div className="space-y-4">
              {(booking.date || booking.time) && (
                <div className="space-y-2">
                  <div className="text-sm text-muted-foreground">Date &amp; Time</div>
                  <div className="flex items-center space-x-4">
                    {booking.date && (
                      <div className="flex items-center space-x-2">
                        <Calendar className="h-5 w-5 text-primary" />
                        <span>{booking.date}</span>
                      </div>
                    )}
                    {booking.time && (
                      <div className="flex items-center space-x-2">
                        <Clock className="h-5 w-5 text-primary" />
                        <span>{booking.time}</span>
                      </div>
                    )}
                  </div>
                </div>
              )}
              <div className="space-y-2">
                <div className="text-sm text-muted-foreground">Ride Info</div>
                <div className="flex items-center space-x-4">
                  <div className="flex items-center space-x-2">
                    {getIconByName(booking.service)}
                    <span>{booking.distance} km</span>
                  </div>
                  <div className="flex items-center space-x-2">
                    <Clock className="h-5 w-5 text-primary" />
                    <span>{booking.duration} min</span>
                  </div>
                </div>
              </div>
            </div>
          </div>

          {booking.driverName && booking.vehicleDetails && (
            <div className="pt-2 border-t">
              <div className="space-y-4">
                <div className="text-sm text-muted-foreground">Driver &amp; Vehicle</div>
                <div className="flex items-center justify-between">
                  <div className="flex items-center space-x-3">
                    <div className="w-12 h-12 rounded-full bg-primary/10 flex items-center justify-center">
                      <User className="h-6 w-6 text-primary" />
                    </div>
                    <div>
                      <div className="font-medium">{booking.driverName}</div>
                      {booking.driverRating ? (
                        <div className="flex items-center text-sm text-muted-foreground">
                          <Star className="h-3 w-3 text-yellow-500 mr-1 fill-yellow-500" />
                          {booking.driverRating}
                        </div>
                      ) : null}
                    </div>
                  </div>
                  <div className="flex items-center space-x-3">
                    <div className="w-12 h-12 rounded-full bg-primary/10 flex items-center justify-center">
                      <Car className="h-6 w-6 text-primary" />
                    </div>
                    <div className="text-sm">{booking.vehicleDetails}</div>
                  </div>
                </div>
              </div>
            </div>
          )}

          <div className="pt-2 border-t">
            <div className="flex items-center justify-between">
              <div>
                <div className="text-sm text-muted-foreground">Total Price</div>
                <div className="text-2xl font-bold">₹{booking.price.toFixed(0)}</div>
              </div>
              <div className="space-x-2">
                {booking.status === 'scheduled' && (
                  <Button variant="destructive" size="sm" disabled={canceling} onClick={handleCancel}>
                    {canceling ? (
                      <span className="flex items-center gap-1.5">
                        <Loader2 className="h-3.5 w-3.5 animate-spin" /> Canceling...
                      </span>
                    ) : (
                      'Cancel Booking'
                    )}
                  </Button>
                )}
                {booking.status === 'completed' && (
                  <Button variant="outline" size="sm" onClick={handleBookRoute}>
                    Book Again
                  </Button>
                )}
                {booking.status === 'canceled' && (
                  <Button size="sm" onClick={handleBookRoute}>
                    Rebook
                  </Button>
                )}
              </div>
            </div>
          </div>
        </div>
      </motion.div>
    </motion.div>
  );
}
