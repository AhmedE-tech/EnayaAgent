import { Linking, Platform, Alert } from 'react-native';

export const mapHelper = {
  openMaps: async (lat?: number | null, lng?: number | null, label: string = 'Service Location') => {
    if (lat == null || lng == null) {
        Alert.alert('Location Unavailable', 'Precise GPS coordinates for this session were not provided by the backend.');
        return;
    }
    const scheme = Platform.select({ ios: 'maps:0,0?q=', android: 'geo:0,0?q=' });
    const latLng = `${lat},${lng}`;
    const labelEncoded = encodeURIComponent(label);
    const url = Platform.select({
      ios: `${scheme}${labelEncoded}@${latLng}`,
      android: `${scheme}${latLng}(${labelEncoded})`
    });

    try {
      if (url) {
        const supported = await Linking.canOpenURL(url);
        if (supported) {
          await Linking.openURL(url);
        } else {
          // Fallback to browser Google Maps
          const fallbackUrl = `https://www.google.com/maps/search/?api=1&query=${latLng}`;
          await Linking.openURL(fallbackUrl);
        }
      }
    } catch (error) {
      Alert.alert('Error', 'Could not open maps application.');
    }
  }
};
