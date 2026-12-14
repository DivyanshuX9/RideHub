'use client';

import { useEffect, useState } from 'react';
import Image from 'next/image';
import { motion } from 'framer-motion';
import { Card, CardContent } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  Carousel,
  CarouselContent,
  CarouselItem,
  CarouselNext,
  CarouselPrevious,
} from '@/components/ui/carousel';
import { promotions } from '@/lib/mock-data';
import { useToast } from '@/hooks/use-toast';
import { useRouter } from 'next/navigation';

export function PromotionsSlider() {
  const [hydrated, setHydrated] = useState(false);
  const [appliedCode, setAppliedCode] = useState<string | null>(null);
  const { toast } = useToast();
  const router = useRouter();

  useEffect(() => {
    setHydrated(true);
  }, []);

  const handleApplyPromo = async (code: string) => {
    setAppliedCode(code);
    try {
      if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(code);
      }
    } catch {
      // ignore clipboard errors on restricted origins
    }
    toast({
      title: `Promo ${code} applied`,
      description: 'Code copied. Enter your trip details to compare rides with this promo.',
    });
    router.push(`/results?promo=${encodeURIComponent(code)}`);
  };

  return (
    <div className="py-4">
      <Carousel
        opts={{
          align: 'start',
          loop: true,
        }}
        className="w-full"
      >
        <CarouselContent>
          {promotions.map((promo) => (
            <CarouselItem key={promo.id} className="sm:basis-1/2 lg:basis-1/3">
              <div className="p-2">
                <motion.div whileHover={{ y: -5 }} transition={{ duration: 0.2 }}>
                  <Card className="overflow-hidden border border-border/80 shadow-sm hover:shadow-md transition-shadow">
                    <div className="relative h-48 w-full">
                      <Image
                        src={promo.image}
                        alt={promo.title}
                        fill
                        sizes="(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 384px"
                        quality={75}
                        className="object-cover"
                      />
                      <div className="absolute inset-0 bg-gradient-to-t from-background/80 to-transparent" />
                      <Badge className="absolute top-4 right-4" variant="secondary">
                        {promo.code}
                      </Badge>
                    </div>
                    <CardContent className="p-6">
                      <h3 className="font-semibold text-lg mb-2">{promo.title}</h3>
                      <p className="text-sm text-muted-foreground mb-4">{promo.description}</p>
                      <div className="flex justify-between items-center w-full">
                        {hydrated ? (
                          <span className="text-xs text-muted-foreground">
                            Valid until {new Date(promo.validUntil).toLocaleDateString()}
                          </span>
                        ) : (
                          <span className="text-xs text-muted-foreground">Loading...</span>
                        )}
                        <Button
                          size="sm"
                          variant={appliedCode === promo.code ? 'default' : 'outline'}
                          onClick={() => handleApplyPromo(promo.code)}
                        >
                          {appliedCode === promo.code ? 'Applied' : 'Apply'}
                        </Button>
                      </div>
                    </CardContent>
                  </Card>
                </motion.div>
              </div>
            </CarouselItem>
          ))}
        </CarouselContent>
        <CarouselPrevious className="hidden sm:flex" />
        <CarouselNext className="hidden sm:flex" />
      </Carousel>
    </div>
  );
}
