import * as Location from 'expo-location';

export const locationService = {
  getCurrentCoords: async (): Promise<{latitude: number; longitude: number} | null> => {
    try {
      let { status } = await Location.requestForegroundPermissionsAsync();
      if (status !== 'granted') {
        console.error('Permission to access location was denied');
        return null;
      }

      let location = await Location.getCurrentPositionAsync({});
      return {
        latitude: location.coords.latitude,
        longitude: location.coords.longitude
      };
    } catch (e) {
      console.error('GPS Error', e);
      return null;
    }
  }
};
