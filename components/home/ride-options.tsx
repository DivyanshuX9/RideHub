'use client';

import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { FilterType } from '@/lib/ride-filters';
import { motion } from 'framer-motion';
import { Bike, Bus, Car, LucideIcon, Train, Zap } from 'lucide-react';
import { useRouter } from 'next/navigation';

interface RideCategoryOption {
  name: string;
  icon: LucideIcon;
  description: string;
  services: string[];
  filter: FilterType;
}

const rideTypes: RideCategoryOption[] = [
  {
    name: 'Car & Auto',
    icon: Car,
    description: 'Private cabs & zero-commission autos',
    services: ['Uber', 'Ola', 'Namma Yatri'],
    filter: 'cars',
  },
  {
    name: 'Bus',
    icon: Bus,
    description: 'Economical city bus transit',
    services: ['MTC', 'DTC', 'BMTC'],
    filter: 'public',
  },
  {
    name: 'Metro',
    icon: Train,
    description: 'Fast urban metro & rail services',
    services: ['CMRL', 'DMRC', 'Namma Metro'],
    filter: 'public',
  },
  {
    name: 'Bike',
    icon: Bike,
    description: 'Quick two-wheeler rides',
    services: ['Rapido', 'Bike Taxi'],
    filter: 'bikes',
  },
  {
    name: 'Eco & Transit',
    icon: Zap,
    description: 'Low-emission ride & transit options',
    services: ['Metro', 'Bus', 'Bike'],
    filter: 'eco',
  },
];

export function RideOptions() {
  const router = useRouter();

  return (
    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-5 gap-4 md:gap-6">
      {rideTypes.map((type, index) => (
        <motion.div
          key={type.name}
          className="card-item h-full"
          initial={{ opacity: 0, y: 20 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true }}
          whileHover={{ scale: 1.03 }}
          whileTap={{ scale: 0.98 }}
          transition={{ duration: 0.35, delay: index * 0.08, ease: 'easeOut' }}
          style={{ willChange: 'transform, opacity' }}
        >
          <Card className="overflow-hidden border border-border/80 shadow-sm hover:shadow-md transition-shadow duration-300 h-full">
            <CardContent className="p-6 flex flex-col items-center text-center h-full">
              <div className="w-12 h-12 rounded-full bg-primary/10 flex items-center justify-center mb-4">
                <type.icon className="h-6 w-6 text-primary" />
              </div>

              <h3 className="font-semibold text-lg mb-2">{type.name}</h3>

              <p className="text-sm text-muted-foreground mb-4">{type.description}</p>

              <div className="text-xs text-muted-foreground mb-4">
                {type.services.join(' • ')}
              </div>

              <Button
                variant="outline"
                size="sm"
                className="w-full mt-auto"
                onClick={() => router.push(`/results?filter=${encodeURIComponent(type.filter)}`)}
              >
                View Options
              </Button>
            </CardContent>
          </Card>
        </motion.div>
      ))}
    </div>
  );
}
