<script lang="ts">
import { I18nService } from '@/services/i18n/i18nService'
import { formLabelVariants, inputVariants } from '@/utils/classPatterns'
import FlexGroup from '../FlexGroup.svelte'
import LabelButton from '../LabelButton.svelte'
import Text from '../Text.svelte'

interface Props {
  name?: string
  color?: string
  isActive?: boolean
  badgeLabel?: string
  nameInputId?: string
  namePlaceholder?: string
}

let {
  name = $bindable(''),
  color = $bindable('gray'),
  isActive = $bindable(false),
  badgeLabel = $bindable(''),
  nameInputId = 'scriptName',
  namePlaceholder = I18nService.getMessage('enterConfigurationName'),
}: Props = $props()

const MAX_NAME_LENGTH = 50
const MIN_NAME_LENGTH = 1
const MAX_BADGE_LENGTH = 4

let nameError = $state('')
let nameTouched = $state(false)
let charCount = $derived(name.length)
// Validation check for name length
$effect(() => {
  const isValid = charCount >= MIN_NAME_LENGTH && charCount <= MAX_NAME_LENGTH
  void isValid // Used for validation logic
})

// Badge preview - shows what the badge will display
let badgePreview = $derived(
  (badgeLabel.trim() || name.trim().slice(0, 3) || 'N/A').slice(0, 4).toUpperCase()
)

function validateName(value: string): string {
  const trimmed = value.trim()

  if (trimmed.length === 0) {
    return I18nService.getMessage('nameRequired') || 'Name is required'
  }

  if (trimmed.length < MIN_NAME_LENGTH) {
    return (
      I18nService.getMessage('nameTooShort') || `Name must be at least ${MIN_NAME_LENGTH} character`
    )
  }

  if (trimmed.length > MAX_NAME_LENGTH) {
    return (
      I18nService.getMessage('nameTooLong') || `Name must be ${MAX_NAME_LENGTH} characters or less`
    )
  }

  return ''
}

function handleNameBlur() {
  nameTouched = true
  nameError = validateName(name)
}

function handleNameInput() {
  if (nameTouched) {
    nameError = validateName(name)
  }
}
</script>

<FlexGroup childrenGap="md" alignItems="start" justifyContent="between">
  <div class="flex-1 min-w-0">
    <div class="flex items-center justify-between mb-1.5">
      <label for={nameInputId} class={formLabelVariants({ size: 'xs', spacing: 'none' })}>
        {I18nService.getMessage('configurationName')}
        <Text classes="text-red-500">*</Text>
      </label>
      <Text
        size="xs"
        color={charCount > MAX_NAME_LENGTH ? 'error' : 'muted'}
        classes="font-mono tabular-nums"
      >
        {charCount}/{MAX_NAME_LENGTH}
      </Text>
    </div>
    <input
      type="text"
      id={nameInputId}
      bind:value={name}
      oninput={handleNameInput}
      onblur={handleNameBlur}
      maxlength={MAX_NAME_LENGTH}
      class={inputVariants({ state: nameError && nameTouched ? 'error' : 'default', size: 'md' })}
      placeholder={namePlaceholder}
      data-testid="config-name-input"
    >
    {#if nameError && nameTouched}
      <Text as="p" size="xs" classes="mt-1 text-red-600 dark:text-red-400">{nameError}</Text>
    {/if}
  </div>
  <div class="shrink-0">
    <Text size="xs" weight="medium" classes="block text-slate-700 dark:text-slate-300 mb-1.5">
      {I18nService.getMessage('color')}
      <Text classes="text-red-500">*</Text>
    </Text>
    <div
      class="relative inline-flex items-center justify-center h-[38px] w-14 rounded-lg border border-black/15 dark:border-white/15 shadow-xs focus-within:ring-2 focus-within:ring-blue-500/30"
      style="background-color: {color}"
    >
      <LabelButton color="secondary" hideType="invisible" minimal>
        {#snippet children()}
          <Text classes="relative inline-flex w-14 h-[38px]">&nbsp;</Text>
        {/snippet}
        {#snippet input()}
          <input type="color" bind:value={color} data-testid="config-color-input">
        {/snippet}
      </LabelButton>
    </div>
  </div>
</FlexGroup>

<!-- Badge label is a power-user cosmetic (the 2–4 char toolbar abbreviation);
     keep it out of the default create flow behind an Advanced disclosure. -->
<details class="mt-3.5 group">
  <summary
    class="flex items-center gap-1.5 cursor-pointer select-none text-xs font-medium text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-slate-100 list-none"
  >
    <span class="transition-transform group-open:rotate-90" aria-hidden="true">▸</span>
    {I18nService.getMessage('advancedOptions') || 'Advanced'}
  </summary>
  <div class="mt-3 pl-3.5">
    <div class="flex items-center justify-between mb-1.5">
      <label for="badgeLabel" class={formLabelVariants({ size: 'xs', spacing: 'none' })}>
        {I18nService.getMessage('badgeLabel')}
        <Text size="xs" color="muted" classes="ml-1 font-normal">(Optional)</Text>
      </label>
      <Text size="xs" color="muted" classes="font-mono tabular-nums">
        {badgeLabel.length}/{MAX_BADGE_LENGTH}
      </Text>
    </div>
    <div class="flex items-center gap-3">
      <input
        type="text"
        id="badgeLabel"
        bind:value={badgeLabel}
        maxlength={MAX_BADGE_LENGTH}
        placeholder="Auto"
        class={inputVariants({ size: 'md' })}
        data-testid="config-badge-input"
      >
      <div
        class="shrink-0 px-2 py-0.5 rounded text-xs font-mono font-bold text-white shadow-xs"
        style="background-color: {color}"
        aria-hidden="true"
      >
        {badgePreview}
      </div>
    </div>
    <Text size="xs" color="muted" classes="mt-1">{I18nService.getMessage('badgeLabelHelp')}</Text>
  </div>
</details>
