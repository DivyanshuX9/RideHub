'use client';

import { Button } from '@/components/ui/button';
import {
    Tooltip,
    TooltipContent,
    TooltipProvider,
    TooltipTrigger
} from '@/components/ui/tooltip';
import { FilterType } from '@/lib/ride-filters';
import { motion } from 'framer-motion';
import { Bike, Bus, Car, CarFront, Clock, IndianRupee, List, Map, Zap } from 'lucide-react';

interface FilterBarProps {
  activeFilter: FilterType;
  setActiveFilter: (filter: FilterType) => void;
  showMap: boolean;
  setShowMap: (show: boolean) => void;
  showPublicOption: boolean;
}

export function FilterBar({
  activeFilter,
  setActiveFilter,
  showMap,
  setShowMap,
  showPublicOption
}: FilterBarProps) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.3 }}
      className="flex flex-col gap-2 bg-card rounded-lg shadow-sm border p-2"
    >
      <div className="flex gap-2 overflow-x-auto scrollbar-none">
        <TooltipProvider>
          <Tooltip>
            <TooltipTrigger asChild>
              <Button
                variant={activeFilter === 'fastest' ? 'default' : 'outline'}
                size="sm"
                aria-pressed={activeFilter === 'fastest'}
                onClick={() => setActiveFilter('fastest')}
                className="shrink-0"
              >
                <Clock className="h-4 w-4 mr-2" />
                Fastest
              </Button>
            </TooltipTrigger>
            <TooltipContent>
              <p>Sort by fastest arrival time</p>
            </TooltipContent>
          </Tooltip>
        </TooltipProvider>
        
        <TooltipProvider>
          <Tooltip>
            <TooltipTrigger asChild>
              <Button
                variant={activeFilter === 'cheapest' ? 'default' : 'outline'}
                size="sm"
                aria-pressed={activeFilter === 'cheapest'}
                onClick={() => setActiveFilter('cheapest')}
                className="shrink-0"
              >
                <IndianRupee className="h-4 w-4 mr-2" />
                Cheapest
              </Button>
            </TooltipTrigger>
            <TooltipContent>
              <p>Sort by lowest price</p>
            </TooltipContent>
          </Tooltip>
        </TooltipProvider>
        
        <TooltipProvider>
          <Tooltip>
            <TooltipTrigger asChild>
              <Button
                variant={activeFilter === 'eco' ? 'default' : 'outline'}
                size="sm"
                aria-pressed={activeFilter === 'eco'}
                onClick={() => setActiveFilter('eco')}
                className="shrink-0"
              >
                <Zap className="h-4 w-4 mr-2" />
                Eco-friendly
              </Button>
            </TooltipTrigger>
            <TooltipContent>
              <p>Show only eco-friendly options</p>
            </TooltipContent>
          </Tooltip>
        </TooltipProvider>

        <TooltipProvider>
          <Tooltip>
            <TooltipTrigger asChild>
              <Button
                variant={activeFilter === 'cars' ? 'default' : 'outline'}
                size="sm"
                aria-pressed={activeFilter === 'cars'}
                onClick={() => setActiveFilter('cars')}
                className="shrink-0"
              >
                <Car className="h-4 w-4 mr-2" />
                Cars
              </Button>
            </TooltipTrigger>
            <TooltipContent>
              <p>Show only car &amp; cab rides</p>
            </TooltipContent>
          </Tooltip>
        </TooltipProvider>

        <TooltipProvider>
          <Tooltip>
            <TooltipTrigger asChild>
              <Button
                variant={activeFilter === 'bikes' ? 'default' : 'outline'}
                size="sm"
                aria-pressed={activeFilter === 'bikes'}
                onClick={() => setActiveFilter('bikes')}
                className="shrink-0"
              >
                <Bike className="h-4 w-4 mr-2" />
                Bikes
              </Button>
            </TooltipTrigger>
            <TooltipContent>
              <p>Show only bike &amp; two-wheeler rides</p>
            </TooltipContent>
          </Tooltip>
        </TooltipProvider>

        <TooltipProvider>
          <Tooltip>
            <TooltipTrigger asChild>
              <Button
                variant={activeFilter === 'autos' ? 'default' : 'outline'}
                size="sm"
                aria-pressed={activeFilter === 'autos'}
                onClick={() => setActiveFilter('autos')}
                className="shrink-0"
              >
                <CarFront className="h-4 w-4 mr-2" />
                Autos
              </Button>
            </TooltipTrigger>
            <TooltipContent>
              <p>Show only auto-rickshaw rides</p>
            </TooltipContent>
          </Tooltip>
        </TooltipProvider>

        {showPublicOption && (
          <TooltipProvider>
            <Tooltip>
              <TooltipTrigger asChild>
                <Button
                  variant={activeFilter === 'public' ? 'default' : 'outline'}
                  size="sm"
                  aria-pressed={activeFilter === 'public'}
                  onClick={() => setActiveFilter('public')}
                  className="shrink-0"
                >
                  <Bus className="h-4 w-4 mr-2" />
                  Public
                </Button>
              </TooltipTrigger>
              <TooltipContent>
                <p>Show only public transport options</p>
              </TooltipContent>
            </Tooltip>
          </TooltipProvider>
        )}
      </div>
      
      <div className="flex gap-2">
        <TooltipProvider>
          <Tooltip>
            <TooltipTrigger asChild>
              <Button
                variant={showMap ? 'default' : 'outline'}
                size="sm"
                onClick={() => setShowMap(true)}
                className="flex-1"
              >
                <Map className="h-4 w-4 mr-2" />
                Map
              </Button>
            </TooltipTrigger>
            <TooltipContent>
              <p>Show map view</p>
            </TooltipContent>
          </Tooltip>
        </TooltipProvider>
        
        <TooltipProvider>
          <Tooltip>
            <TooltipTrigger asChild>
              <Button
                variant={!showMap ? 'default' : 'outline'}
                size="sm"
                onClick={() => setShowMap(false)}
                className="flex-1"
              >
                <List className="h-4 w-4 mr-2" />
                List Only
              </Button>
            </TooltipTrigger>
            <TooltipContent>
              <p>Hide map view</p>
            </TooltipContent>
          </Tooltip>
        </TooltipProvider>
      </div>
    </motion.div>
  );
}