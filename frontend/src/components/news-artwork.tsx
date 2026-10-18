import { Image } from 'expo-image';
import { useId } from 'react';
import { StyleSheet, View, type ViewStyle } from 'react-native';
import Svg, { Circle, Defs, G, Line, LinearGradient, Path, Rect, Stop } from 'react-native-svg';

export type ThumbVariant = 'vaccine' | 'mask' | 'clinic' | 'chart' | 'virus' | 'treatment';

export function Thumbnail({ variant = 'vaccine', style }: { variant?: ThumbVariant; style?: ViewStyle }) {
  const id = `art-${useId().replace(/:/g, '')}`;
  const backgrounds: Record<Exclude<ThumbVariant, 'vaccine'>, [string, string]> = {
    mask: ['#22578E', '#14B8A6'], clinic: ['#91B7FA', '#D5E2FF'],
    chart: ['#E4EDFF', '#BDD2FA'], virus: ['#0D2039', '#193F78'],
    treatment: ['#0F766E', '#12A697'],
  };

  return (
    <View style={[styles.frame, style]}>
      {variant === 'vaccine' ? (
        <Image source={require('@/assets/images/covid-vaccine.png')} contentFit="cover" style={StyleSheet.absoluteFill} />
      ) : (
        <Svg width="100%" height="100%" viewBox="0 0 320 160" preserveAspectRatio="xMidYMid slice" style={StyleSheet.absoluteFill}>
          <Defs>
            <LinearGradient id={id} x1="0%" y1="0%" x2="100%" y2="100%">
              <Stop offset="0" stopColor={backgrounds[variant][0]} />
              <Stop offset="1" stopColor={backgrounds[variant][1]} />
            </LinearGradient>
          </Defs>
          <Rect width={320} height={160} fill={`url(#${id})`} />
          {variant === 'chart' && (
            <>
              {[32, 76, 120].map((y) => <Line key={y} x1={36} x2={284} y1={y} y2={y} stroke="#FFFFFF" strokeWidth={3} strokeOpacity={0.8} />)}
              {[60, 88, 76, 116, 100].map((height, index) => <Rect key={index} x={52 + index * 48} y={160 - height} width={32} height={height} rx={8} fill={index === 4 ? '#142D4E' : index === 3 ? '#2563EB' : '#91B7FA'} />)}
              <Path d="M44 92 100 60 152 76 204 28 280 44" fill="none" stroke="#14B8A6" strokeWidth={7} strokeLinejoin="round" strokeLinecap="round" />
              <Circle cx={280} cy={44} r={10} fill="white" stroke="#14B8A6" strokeWidth={6} />
            </>
          )}
          {variant === 'mask' && (
            <>
              <Circle cx={278} cy={5} r={102} fill="#FFFFFF" opacity={0.09} />
              <Circle cx={24} cy={178} r={85} fill="#142D4E" opacity={0.14} />
              <Rect x={53} y={76} width={214} height={52} rx={26} stroke="white" strokeWidth={6} fill="none" />
              <Rect x={76} y={48} width={168} height={96} rx={32} fill="white" stroke="#E2E8F0" strokeWidth={3} />
              {[72, 96, 120].map((y) => <Line key={y} x1={92} x2={228} y1={y} y2={y} stroke="#C3D5FA" strokeWidth={5} strokeLinecap="round" />)}
            </>
          )}
          {variant === 'clinic' && (
            <>
              <Circle cx={260} cy={12} r={32} fill="#EAF1FF" />
              <Rect x={20} y={88} width={70} height={90} rx={6} fill="#C6D8FC" />
              <Rect x={232} y={76} width={68} height={90} rx={6} fill="#C6D8FC" />
              <Rect x={84} y={28} width={152} height={142} rx={5} fill="white" />
              <Rect x={84} y={20} width={152} height={20} rx={8} fill="#142D4E" />
              <Rect x={144} y={52} width={32} height={32} rx={6} fill="#2563EB" />
              <Path d="M160 58V78 M150 68H170" stroke="white" strokeWidth={8} />
              {[100, 148, 196].map((x) => <Rect key={x} x={x} y={100} width={24} height={20} rx={4} fill="#BFD3FA" />)}
              {[100, 196].map((x) => <Rect key={x} x={x} y={132} width={24} height={20} rx={4} fill="#BFD3FA" />)}
              <Rect x={144} y={144} width={32} height={30} rx={6} fill="#14B8A6" />
            </>
          )}
          {variant === 'virus' && (
            <>
              <Circle cx={160} cy={80} r={104} fill="#1E4581" opacity={0.5} />
              {Array.from({ length: 12 }, (_, i) => (
                <G key={i} rotation={i * 30} origin="160, 80">
                  <Line x1={160} x2={160} y1={24} y2={-4} stroke="#55E7D6" strokeWidth={6} />
                  <Circle cx={160} cy={-4} r={8} fill="#55E7D6" />
                </G>
              ))}
              <Circle cx={160} cy={80} r={56} fill="#14B8A6" />
              <Circle cx={140} cy={60} r={20} fill="#FFFFFF" opacity={0.2} />
              <Circle cx={180} cy={96} r={10} fill="#0F766E" opacity={0.5} />
              <Circle cx={144} cy={104} r={7} fill="#0F766E" opacity={0.5} />
            </>
          )}
          {variant === 'treatment' && (
            <>
              <Circle cx={55} cy={16} r={80} fill="white" opacity={0.07} />
              <Circle cx={278} cy={170} r={82} fill="#142D4E" opacity={0.12} />
              <Path d="M140 -8H180V56L224 136Q233 160 210 160H110Q87 160 96 136L140 56Z" fill="#F3FAFA" />
              <Path d="M120 104H200L224 148Q228 160 210 160H110Q92 160 96 148Z" fill="#4278EF" />
              <Line x1={137} x2={183} y1={0} y2={0} stroke="#CBD5E1" strokeWidth={6} strokeLinecap="round" />
              <Circle cx={164} cy={80} r={7} fill="#14B8A6" />
              <Circle cx={148} cy={132} r={8} fill="#C3D5FA" />
              <Circle cx={180} cy={148} r={6} fill="#C3D5FA" />
              <Rect x={248} y={52} width={24} height={92} rx={12} fill="#DDF5F1" />
              <Rect x={248} y={100} width={24} height={44} rx={12} fill="#6D8898" />
            </>
          )}
        </Svg>
      )}
    </View>
  );
}

const styles = StyleSheet.create({ frame: { overflow: 'hidden', position: 'relative' } });
