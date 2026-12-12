import { memo, type ReactNode } from 'react';
import { Platform, StyleSheet, Text, View } from 'react-native';
import Animated, {
  useAnimatedReaction,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withTiming,
  type SharedValue,
} from 'react-native-reanimated';

import { useI18n } from '~/context/i18n';

import {
  coral,
  Gutter,
  ink,
  Mark,
  paper,
  Photograph,
  red,
  Walker,
  white,
  wine,
} from './artwork';
import type { Summary } from './summary';

export const PAGE_WIDTH = 326,
  PAGE_HEIGHT = 522;
const mono = Platform.select({ ios: 'Menlo', android: 'monospace' });

type LabelProps = {
  children: string | number;
  y: number;
  x?: number;
  w?: number;
  size?: number;
  color?: string;
  bold?: boolean;
  code?: boolean;
  align?: 'left' | 'center' | 'right';
  lines?: number;
};

// Fixed print coordinates keep the page proportions independent of screen size.
function Label({
  children,
  x = 24,
  y,
  w = 278,
  size = 15,
  color = ink,
  bold = false,
  code = false,
  align = 'left',
  lines = 1,
}: LabelProps) {
  return (
    <Text
      adjustsFontSizeToFit
      minimumFontScale={0.58}
      numberOfLines={lines}
      allowFontScaling={false}
      style={{
        position: 'absolute',
        left: x,
        top: y,
        width: w,
        color,
        fontSize: size,
        textAlign: align,
        fontFamily: code ? mono : undefined,
        fontWeight: bold ? '700' : '500',
        letterSpacing: code ? 0 : size >= 32 ? -size * 0.052 : -0.25,
        lineHeight: Math.ceil(size * (size >= 32 ? 1.08 : 1.23)),
        includeFontPadding: false,
      }}
    >
      {children}
    </Text>
  );
}

function Cover({ year, pt }: { year: number; pt: boolean }) {
  return (
    <>
      <Label y={50} size={17} lines={1} color={white}>
        {pt ? 'Passaporte' : 'Passport'}
      </Label>
      <Mark x={248} y={52} w={52} color={white} />
      <View style={{ top: 122 }}>
        <Walker />
      </View>
      <Label y={438} size={24} color={white}>
        BR
      </Label>
      <Label y={482} size={12} color={white}>
        Choose Life / Highline
      </Label>
      <Label y={479} size={15} color={white} bold align="right">
        {year}
      </Label>
    </>
  );
}

function StampImpression({
  position,
  order,
  children,
}: {
  position: SharedValue<number>;
  order: number;
  children: ReactNode;
}) {
  const impression = useSharedValue(0);
  const reduced = useReducedMotion();
  // Ink lands once the previous sheet exposes the stamp. Keep it visible
  // while turning back from the distance page or cancelling a drag.
  useAnimatedReaction(
    () => position.get() >= 1.76,
    (visible, wasVisible) => {
      if (visible === wasVisible) return;
      impression.set(
        visible
          ? withDelay(100 + order * 180, withTiming(1, { duration: 185 }))
          : 0,
      );
    },
  );
  const style = useAnimatedStyle(() => ({
    opacity: reduced ? 1 : impression.get(),
    transform: [{ scale: reduced ? 1 : 1.17 - 0.17 * impression.get() }],
  }));
  return (
    <Animated.View style={[StyleSheet.absoluteFill, style]}>
      {children}
    </Animated.View>
  );
}

function Stamps({
  data,
  pt,
  position,
}: {
  data: Summary;
  pt: boolean;
  position: SharedValue<number>;
}) {
  const { stamps } = data;
  const dateFormat = new Intl.DateTimeFormat(pt ? 'pt-BR' : 'en-US', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
  const extra = stamps.length - 3;
  return (
    <>
      <Label y={65} size={51} bold color={wine}>
        {stamps.length + ' highline' + (stamps.length === 1 ? '' : 's')}
      </Label>
      <Label y={130}>
        {extra > 0
          ? pt
            ? 'As três primeiras do ano.'
            : 'Your first three this year.'
          : pt
            ? 'Um carimbo por linha registrada.'
            : 'One stamp per logged line.'}
      </Label>
      {stamps.slice(0, 3).map((stamp, i) => {
        const color = [wine, red, ink][i],
          radius = i === 1 ? 5 : 52;
        return (
          <StampImpression key={i} position={position} order={i}>
            <View
              style={{
                position: 'absolute',
                top: stamps.length === 1 ? 246 : [178, 267, 363][i],
                left: stamps.length === 1 ? 68 : [25, 119, 32][i],
                width: 184,
                height: 91,
                borderRadius: radius,
                borderColor: color,
                borderWidth: 2.25,
                transform: [{ rotate: ['-8deg', '7deg', '-5deg'][i] }],
              }}
            >
              <View
                style={{
                  margin: 3,
                  flex: 1,
                  borderRadius: radius,
                  borderWidth: 1,
                  borderColor: color,
                }}
              />
              <Label
                x={9}
                w={162}
                y={13}
                code
                size={9}
                color={color}
                align="center"
              >
                BR / HIGHLINE
              </Label>
              <Label
                x={9}
                w={162}
                y={29}
                bold
                size={21}
                color={color}
                align="center"
              >
                {stamp.name}
              </Label>
              <Label
                x={9}
                w={162}
                y={60}
                code
                size={11}
                color={color}
                align="center"
              >
                {dateFormat
                  .format(stamp.date)
                  .replace(/ de |\.|,/g, ' ')
                  .toUpperCase()}
              </Label>
            </View>
          </StampImpression>
        );
      })}
      {extra > 0 && (
        <Label x={218} w={80} y={404} size={25} color={wine} bold align="right">
          {'+' + extra}
        </Label>
      )}
    </>
  );
}

function Activity({ data, pt }: { data: Summary; pt: boolean }) {
  const formatter = new Intl.DateTimeFormat(pt ? 'pt-BR' : 'en-US', {
    month: 'long',
  });
  const months = data.months.map((_, i) =>
    formatter.format(new Date(data.year, i, 1)),
  );
  const month = months[data.peakMonth];
  return (
    <>
      <Label y={65} size={51} bold color={wine}>
        {month[0].toUpperCase() + month.slice(1)}
      </Label>
      <Label y={135} lines={2}>
        {data.tiedMonth
          ? pt
            ? 'Um dos meses com mais registros.'
            : 'One of your most logged months.'
          : pt
            ? 'Foi o mês com mais registros.'
            : 'Your month with the most entries.'}
      </Label>
      {data.months.map((v, i) => {
        const h = (144 * v) / data.peak,
          x = 24 + i * 23.4,
          color = v === data.peak ? red : wine;
        return (
          <View
            key={i}
            style={{
              position: 'absolute',
              left: x,
              width: 19,
              height: 200,
              top: 184,
            }}
          >
            <View
              style={{
                position: 'absolute',
                bottom: 25,
                height: Math.max(h, 2),
                width: 18,
                backgroundColor: v ? color : '#c4aba6',
              }}
            />
            {v > 0 && (
              <Label
                x={0}
                w={18}
                y={154 - h}
                size={14}
                bold
                color={color}
                align="center"
              >
                {v}
              </Label>
            )}
            <Label x={0} w={18} y={185} size={11} code align="center">
              {months[i][0].toUpperCase()}
            </Label>
          </View>
        );
      })}
      <Label y={418} bold color={wine} size={19}>
        {pt
          ? data.peak + ' em ' + month + ', ' + data.count + ' no ano.'
          : data.peak + ' in ' + month + ', ' + data.count + ' this year.'}
      </Label>
    </>
  );
}

type Props = {
  index: number;
  data: Summary;
  name: string;
  position: SharedValue<number>;
};
export const PassportPage = memo(function PassportPage({
  index,
  data,
  name,
  position,
}: Props) {
  const { locale } = useI18n();
  const pt = locale === 'pt',
    language = pt ? 'pt-BR' : 'en-US';
  const { stamps, year, most, full, cadenas, count } = data,
    first = stamps[0];
  const meters =
    data.meters.toLocaleString(language, { maximumFractionDigits: 2 }) + ' m';
  const dark = index === 0 || index === 3 || index === 7;
  const fg = dark ? white : ink;
  const titles = pt
    ? [
        'Passaporte',
        'Primeiro registro',
        'Por onde você passou',
        'Distância registrada',
        data.tiedLine || count === 1 ? 'Na sua fita' : 'Sua segunda casa',
        'De ponta a ponta',
        'Seu ritmo',
        'Meu ano na fita',
      ]
    : [
        'Passport',
        'First entry',
        'Where you went',
        'Logged distance',
        data.tiedLine || count === 1 ? 'On the line' : 'Your second home',
        'End to end',
        'Your rhythm',
        'My year on the line',
      ];
  const rule = (top: number, color = fg) => (
    <View
      style={{
        position: 'absolute',
        left: 24,
        right: 24,
        top,
        height: 1,
        backgroundColor: color,
      }}
    />
  );
  return (
    <View
      style={[
        styles.page,
        { backgroundColor: dark ? wine : index === 2 ? '#F3D6CE' : paper },
      ]}
    >
      {index === 0 ? (
        <Cover year={year} pt={pt} />
      ) : (
        <>
          <Label y={22} bold color={fg} w={245}>
            {titles[index]}
          </Label>
          <Label y={21} size={16} color={fg} bold align="right">
            {'0' + (index + 1)}
          </Label>
          {rule(50)}
          {index === 1 && (
            <>
              <Label y={67} size={52} color={wine} bold>
                {(pt ? 'Oi, ' : 'Hi, ') + name + '.'}
              </Label>
              <Photograph image={first.image} x={24} y={143} w={191} h={220} />
              <View
                style={{
                  position: 'absolute',
                  left: 170,
                  top: 210,
                  width: 150,
                  height: 15,
                  transform: [{ rotate: '90deg' }],
                }}
              >
                <Label x={0} w={150} y={0} code size={11} color={wine}>
                  {'BR  /  ' +
                    first.date
                      .toLocaleDateString(language, {
                        day: '2-digit',
                        month: 'short',
                        year: 'numeric',
                      })
                      .toUpperCase()}
                </Label>
              </View>
              <Mark x={244} y={304} w={48} color={wine} />
              <Label y={381} size={29} bold>
                {first.name}
              </Label>
              <Label y={423} lines={2}>
                {pt
                  ? 'Foi aqui que você fez seu primeiro registro de ' +
                    year +
                    '.'
                  : 'Your first entry of ' + year + ' was here.'}
              </Label>
            </>
          )}
          {index === 2 && <Stamps data={data} pt={pt} position={position} />}
          {index === 3 && (
            <>
              <Label y={67} size={84} color={white} bold>
                {meters}
              </Label>
              <Label y={161} size={24} color={white}>
                {pt ? 'registrados na fita' : 'logged on the line'}
              </Label>
              <View style={{ position: 'absolute', top: 186, left: 51 }}>
                <Walker width={224} />
              </View>
              <Label y={409} lines={3} color={white}>
                {pt
                  ? 'E os passos que você não registrou?\nTambém fazem parte do seu ano.'
                  : 'And the steps you didn’t log?\nThey’re part of your year, too.'}
              </Label>
            </>
          )}
          {index === 4 && (
            <>
              <Label y={62} lines={2} size={50} color={wine} bold>
                {most.name}
              </Label>
              <Photograph image={most.image} x={0} y={181} w={326} h={171} />
              <Label y={365} size={50} color={wine} bold>
                {most.count + (pt ? ' de ' : ' of ') + count}
              </Label>
              <Label y={427} lines={2}>
                {pt
                  ? most.count === 1
                    ? 'registro foi nessa linha.'
                    : 'registros foram nessa linha.'
                  : most.count === 1
                    ? 'entry was on this line.'
                    : 'entries were on this line.'}
              </Label>
            </>
          )}
          {index === 5 && (
            <>
              {[full, cadenas].map((n, i) => (
                <View
                  key={i}
                  style={{
                    top: 55 + 183 * i,
                    position: 'absolute',
                    width: 326,
                  }}
                >
                  <Label y={0} w={158} size={146} bold color={wine}>
                    {n}
                  </Label>
                  <Label y={108} x={179} w={123} size={29} bold align="right">
                    {(i ? 'cadena' : 'full line') + (n === 1 ? '' : 's')}
                  </Label>
                </View>
              ))}
              {rule(234, wine)}
              <Label y={437} code size={11} color={wine}>
                {(pt ? 'REGISTROS DE ' : 'LOGGED IN ') + year}
              </Label>
            </>
          )}
          {index === 6 && <Activity data={data} pt={pt} />}
          {index === 7 && (
            <>
              <Label y={61} size={53} w={232} bold color={white}>
                {name}
              </Label>
              <Mark x={266} y={68} w={35} color={white} />
              <Photograph
                image={stamps[stamps.length - 1].image}
                x={24}
                y={134}
                w={278}
                h={135}
              />
              {[meters, stamps.length, full, cadenas].map((v, j) => {
                const x = 24 + 150 * (j % 2),
                  y = 284 + 89 * Math.floor(j / 2);
                return (
                  <View
                    key={j}
                    style={{
                      position: 'absolute',
                      left: x,
                      top: y,
                      width: 130,
                    }}
                  >
                    <Label x={0} y={0} w={130} size={34} bold color={white}>
                      {v}
                    </Label>
                    <Label x={0} y={42} w={130} size={14} color={white}>
                      {j === 0
                        ? pt
                          ? 'registrados'
                          : 'logged'
                        : ['', 'highline', 'full line', 'cadena'][j] +
                          (v === 1 ? '' : 's')}
                    </Label>
                  </View>
                );
              })}
              {rule(363, coral)}
            </>
          )}
          {rule(473, dark ? coral : wine)}
          <Label y={487} code size={11} color={fg} w={218}>
            {'CHOOSELIFE   /   ' + (index === 7 ? name.toUpperCase() : 'BR')}
          </Label>
          <Label y={487} code size={11} color={fg} align="right">
            {year}
          </Label>
        </>
      )}
      <Gutter />
    </View>
  );
});
const styles = StyleSheet.create({
  page: {
    width: PAGE_WIDTH,
    height: PAGE_HEIGHT,
    overflow: 'hidden',
    borderRadius: 12,
  },
});
