import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { Colors } from '@/constants/theme';
import type { PluginInfo, SkillInfo } from '@/lib/opencode/types';

type Palette = typeof Colors.light;

/** Skills & plugins panel for the composer's + menu. Each skill row is a full
 *  press target that activates the skill for the active chat session. */
export function ComposerSkillsPanel({ skills, plugins, palette, onSkillSelect }: {
  skills: SkillInfo[];
  plugins: PluginInfo[];
  palette: Palette;
  onSkillSelect?: (skill: SkillInfo) => void;
}) {
  const { t } = useTranslation();
  return (
    <View style={styles.stack}>
      <Text style={[styles.sectionHeader, { color: palette.muted }]}>{t('chat:composer.skills')}</Text>
      {skills.length > 0 ? skills.map((skill) => (
        <Pressable
          key={skill.id}
          testID={`chat-skill-${skill.id}`}
          accessibilityRole="button"
          accessibilityLabel={`${skill.name}${skill.description ? ` — ${skill.description}` : ''}`}
          disabled={!onSkillSelect}
          onPress={() => onSkillSelect?.(skill)}
          style={({ pressed }) => [
            styles.skillRow,
            { borderColor: palette.border, backgroundColor: palette.surfaceAlt, opacity: pressed ? 0.75 : 1 },
          ]}>
          <View style={styles.skillRowHeader}>
            <Text style={[styles.commandName, { color: palette.text }]}>{skill.name}</Text>
            <MaterialCommunityIcons name="play-circle-outline" size={20} color={palette.tint} />
          </View>
          {skill.description ? <Text numberOfLines={3} style={[styles.commandDescription, { color: palette.muted }]}>{skill.description}</Text> : null}
        </Pressable>
      )) : <Text style={[styles.emptyText, { color: palette.muted }]}>{t('chat:composer.noSkills')}</Text>}
      <Text style={[styles.sectionHeader, { color: palette.muted }]}>{t('chat:composer.plugins')}</Text>
      {plugins.length > 0 ? plugins.map((plugin) => (
        <View key={plugin.id ?? plugin.label} style={[styles.skillRow, { borderColor: palette.border, backgroundColor: palette.surfaceAlt }]}>
          <Text style={[styles.commandName, { color: palette.text }]}>{plugin.label}</Text>
          <Text style={[styles.commandDescription, { color: plugin.state === 'failed' ? palette.danger : palette.muted }]}>
            {plugin.state === 'failed' ? (plugin.detail ?? t('common:labels.unavailable')) : t('common:labels.active')}
          </Text>
        </View>
      )) : <Text style={[styles.emptyText, { color: palette.muted }]}>{t('chat:composer.noPlugins')}</Text>}
    </View>
  );
}

const styles = StyleSheet.create({
  stack: { gap: 10, paddingHorizontal: 12, paddingTop: 4 },
  commandName: { fontSize: 14, fontWeight: '600' },
  commandDescription: { fontSize: 12 },
  skillRow: { borderWidth: StyleSheet.hairlineWidth, borderRadius: 12, padding: 12, gap: 3 },
  skillRowHeader: { alignItems: 'center', flexDirection: 'row', gap: 8, justifyContent: 'space-between' },
  sectionHeader: { fontSize: 12, fontWeight: '700', letterSpacing: 0.6, textTransform: 'uppercase', paddingTop: 4 },
  emptyText: { fontSize: 13, paddingVertical: 4 },
});
