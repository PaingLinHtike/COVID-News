import { View } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { lightPalette, resolveThemeColor, useAppTheme } from '@/context/theme';

// Each drawing uses the same centered 24×24 canvas. SVG geometry avoids the
// Android text baseline/font padding used by font-based symbol renderers.
const paths = {
  lock: 'M6 10H18V21H6Z M8 10V7A4 4 0 0 1 16 7V10',
  eye: 'M2 12C7 4 17 4 22 12C17 20 7 20 2 12Z M15 12A3 3 0 1 1 9 12A3 3 0 1 1 15 12Z',
  eyeOff: 'M3 3 21 21 M10 6C15 5 19 8 22 12L19 16 M14 18C9 19 5 16 2 12L5 8 M10 10A3 3 0 0 0 14 14',
  camera: 'M3 6H7L9 3H15L17 6H21V21H3Z M16 13A4 4 0 1 1 8 13A4 4 0 1 1 16 13Z',
  chevronDown: 'M5 9 12 16 19 9',
  globe: 'M21 12A9 9 0 1 1 3 12A9 9 0 1 1 21 12Z M3 12H21 M12 3C6 8 6 16 12 21C18 16 18 8 12 3Z',
  home: 'M3 10 12 3 21 10V21H15V14H9V21H3Z',
  compass: 'M21 12A9 9 0 1 1 3 12A9 9 0 1 1 21 12Z M16 8 14 14 8 16 10 10Z',
  sparkle: 'M10 3 12.5 9.5 19 12 12.5 14.5 10 21 7.5 14.5 1 12 7.5 9.5Z M20 2V6 M18 4H22 M20 18V22 M18 20H22',
  bookmark: 'M6 3H18V21L12 17 6 21Z',
  user: 'M16 7A4 4 0 1 1 8 7A4 4 0 1 1 16 7Z M4 21V19A8 8 0 0 1 20 19V21',
  search: 'M18 10.5A7.5 7.5 0 1 1 3 10.5A7.5 7.5 0 1 1 18 10.5Z M16 16 21 21',
  bell: 'M5 10A7 7 0 0 1 19 10C19 15 21 17 21 17H3S5 15 5 10Z M10 20A2 2 0 0 0 14 20',
  sliders: 'M3 7H13 M17 7H21 M15 4V10 M3 17H7 M11 17H21 M9 14V20',
  chart: 'M3 21H21 M5 21V11 M12 21V3 M19 21V15',
  chevronLeft: 'M15 5 8 12 15 19',
  chevronRight: 'M9 5 16 12 9 19',
  more: 'M5 12H5.01 M12 12H12.01 M19 12H19.01',
  clock: 'M21 12A9 9 0 1 1 3 12A9 9 0 1 1 21 12Z M12 6V12L16 14',
  shield: 'M12 2 21 6V12C21 17 17 20 12 22C7 20 3 17 3 12V6Z M8 12 11 15 16 10',
  share: 'M12 15V3 M7 8 12 3 17 8 M5 11H3V21H21V11H19',
  plus: 'M12 5V19 M5 12H19',
  mic: 'M9 5A3 3 0 0 1 15 5V11A3 3 0 0 1 9 11Z M5 10V11A7 7 0 0 0 19 11V10 M12 18V22 M9 22H15',
  send: 'M12 20V4 M5 11 12 4 19 11',
  trash: 'M3 5H21 M9 5V2H15V5 M5 5 6 22H18L19 5 M10 9V18 M14 9V18',
  sort: 'M7 3V21 M3 7 7 3 11 7 M17 21V3 M13 17 17 21 21 17',
  syringe: 'M16 3 21 8 M19 2 22 5 M18 4 20 6 M5 14 14 5 19 10 10 19H5Z M3 21 5 19 M9 10 12 13',
  virus: 'M18 12A6 6 0 1 1 6 12A6 6 0 1 1 18 12Z M12 2V6 M12 18V22 M2 12H6 M18 12H22 M5 5 8 8 M16 16 19 19 M5 19 8 16 M16 8 19 5 M10 10H10.01 M14 11H14.01 M11 14H11.01',
  pill: 'M4.5 19.5A5.1 5.1 0 0 1 4.5 12.3L12.3 4.5A5.1 5.1 0 0 1 19.5 11.7L11.7 19.5A5.1 5.1 0 0 1 4.5 19.5Z M8.4 8.4 15.6 15.6',
  microscope: 'M9 3 14 1 18 10 13 12Z M11 12 12 15 16 13 15 11 M17 8C23 12 21 20 15 20H7 M3 23H23 M8 20V23 M8 16H3',
  building: 'M3 21V3H15V21 M15 9H21V21 M1 21H23 M7 7H11 M7 11H11 M7 15H11',
  heart: 'M12 21 3.6 12.6C-2 7 5 0 10.6 5.6L12 7 13.4 5.6C19 0 26 7 20.4 12.6Z',
  flame: 'M13 2C16 7 20 9 20 14A8 8 0 0 1 4 14C4 11 6 9 8 8C7 12 10 13 11 10C12 7 12 5 13 2Z',
  mail: 'M3 5H21V19H3Z M3 5 12 12 21 5',
  location: 'M12 22S4 14 4 9A8 8 0 0 1 20 9C20 14 12 22 12 22Z M15 9A3 3 0 1 1 9 9A3 3 0 1 1 15 9Z',
  article: 'M3 3H17V21H5A2 2 0 0 1 3 19Z M17 7H21V19A2 2 0 0 1 17 19 M7 7H13 M7 11H13 M7 15H11',
  check: 'M5 12 10 17 19 7',
  info: 'M21 12A9 9 0 1 1 3 12A9 9 0 1 1 21 12Z M12 11V17 M12 7H12.01',
  menu: 'M4 6H20 M4 12H20 M4 18H20',
  edit: 'M4 20H8L19 9 15 5 4 16Z M14 6 18 10',
  close: 'M5 5 19 19 M19 5 5 19',
  sun: 'M12 4V2 M12 22V20 M4 12H2 M22 12H20 M6.3 6.3 4.9 4.9 M19.1 19.1 17.7 17.7 M17.7 6.3 19.1 4.9 M4.9 19.1 6.3 17.7 M17 12A5 5 0 1 1 7 12A5 5 0 1 1 17 12Z',
  moon: 'M20 15.5A8.5 8.5 0 0 1 8.5 4 8.5 8.5 0 1 0 20 15.5Z',
} as const;

export type IconName = keyof typeof paths;

export function AppIcon({
  name,
  color = lightPalette.navy,
  size = 24,
  filled = false,
}: {
  name: IconName;
  color?: string;
  size?: number;
  filled?: boolean;
}) {
  const { palette } = useAppTheme();
  const themedColor = resolveThemeColor(color, palette) ?? color;
  return (
    <View
      accessible={false}
      pointerEvents="none"
      style={{ width: size, height: size, flexShrink: 0, alignItems: 'center', justifyContent: 'center' }}>
      <Svg width={size} height={size} viewBox="0 0 24 24" preserveAspectRatio="xMidYMid meet">
        <Path
          d={paths[name]}
          fill={filled ? themedColor : 'none'}
          stroke={themedColor}
          strokeWidth={1.8}
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </Svg>
    </View>
  );
}

