import { useState } from "react";
import { GoogleMap, Marker, useLoadScript } from "@react-google-maps/api";
import { Loader2, LocateFixed, MapPin } from "lucide-react";
import type { Location } from "@shared/schema";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

const MAPS_KEY = import.meta.env.VITE_GOOGLE_MAPS_API_KEY;
const WORLD = { lat: 20, lng: 0 };

interface LocationPickerProps {
  location: Location | undefined;
  onChange: (location: Location, address?: string) => void;
}

export function LocationPicker({ location, onChange }: LocationPickerProps) {
  const [message, setMessage] = useState("");

  const locate = () => {
    setMessage("Looking for you...");
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => {
        setMessage("");
        onChange({ lat: coords.latitude, lng: coords.longitude });
      },
      () => setMessage("Your browser did not share a location."),
    );
  };

  return (
    <div className="space-y-2">
      <Label>Location</Label>
      {MAPS_KEY ? (
        <MapInput location={location} onChange={onChange} />
      ) : (
        <CoordinateInputs location={location} onChange={onChange} />
      )}
      <div className="flex items-center gap-3 text-sm text-muted-foreground">
        <Button type="button" variant="outline" size="sm" onClick={locate}>
          <LocateFixed className="h-4 w-4 mr-2" />
          Use my location
        </Button>
        {message}
      </div>
    </div>
  );
}

function MapInput({ location, onChange }: LocationPickerProps) {
  const { isLoaded, loadError } = useLoadScript({ googleMapsApiKey: MAPS_KEY });

  const onMapClick = async (e: google.maps.MapMouseEvent) => {
    if (!e.latLng) return;
    const place = { lat: e.latLng.lat(), lng: e.latLng.lng() };
    onChange(place);
    try {
      const { results } = await new google.maps.Geocoder().geocode({ location: place });
      if (results[0]) onChange(place, results[0].formatted_address);
    } catch (error) {
      console.error("No address found for this spot:", error);
    }
  };

  if (loadError) return <CoordinateInputs location={location} onChange={onChange} />;

  return (
    <>
      <div className="h-[300px] w-full rounded-md border">
        {isLoaded ? (
          <GoogleMap
            zoom={location ? 15 : 2}
            center={location ?? WORLD}
            mapContainerClassName="w-full h-full rounded-md"
            onClick={onMapClick}
            options={{ streetViewControl: false, mapTypeControl: false }}
          >
            {location && <Marker position={location} />}
          </GoogleMap>
        ) : (
          <div className="h-full flex items-center justify-center bg-muted">
            <Loader2 className="h-6 w-6 animate-spin" />
          </div>
        )}
      </div>
      <p className="text-sm text-muted-foreground flex items-center">
        <MapPin className="h-4 w-4 mr-1" />
        Click on the map to set the location
      </p>
    </>
  );
}

// Used without a Google Maps key, so the form still works.
function CoordinateInputs({ location, onChange }: LocationPickerProps) {
  const { lat = NaN, lng = NaN } = location ?? {};
  const shown = (value: number) => (Number.isNaN(value) ? "" : value);

  return (
    <div className="grid grid-cols-2 gap-4">
      <Input
        type="number"
        step="any"
        aria-label="Latitude"
        placeholder="Latitude"
        value={shown(lat)}
        onChange={(e) => onChange({ lat: e.target.valueAsNumber, lng })}
      />
      <Input
        type="number"
        step="any"
        aria-label="Longitude"
        placeholder="Longitude"
        value={shown(lng)}
        onChange={(e) => onChange({ lat, lng: e.target.valueAsNumber })}
      />
    </div>
  );
}
