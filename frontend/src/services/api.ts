import { Platform } from 'react-native';
import { createHttpClient } from './http-client';

const fallback = Platform.OS === 'android' ? 'http://10.0.2.2:8080/api' : 'http://127.0.0.1:8080/api';
export const api = createHttpClient(process.env.EXPO_PUBLIC_API_URL || fallback);
