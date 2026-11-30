import { describe, expect, test } from 'vitest'
import {
  getPetStyle,
  getPetStyleState,
  listPetStyles,
  petPoseIds,
  resolvePetStyleState,
} from '../../src/shared/pet-style'
import {
  petSpeciesGroup,
  petSpeciesGroupIds,
  petSpeciesOptions,
} from '../../src/shared/pet-species'

describe('built-in pet styles', () => {
  test('exposes the complete six-pose watercolor style', () => {
    const style = getPetStyle()
    expect(style.id).toBe('mqmz-watercolor')
    expect(style.states.map((state) => state.id)).toEqual([...petPoseIds])
    expect(style.states[0]?.reference).toBe('photos')
    expect(
      style.states.slice(1).every((state) => state.reference === 'base'),
    ).toBe(true)
    expect(listPetStyles().map(style => style.id)).toEqual(['mqmz-watercolor', 'mqmz-retro-pixel'])
  })

  test('retro pixel style covers every pose and character group without watercolor prompts', () => {
    const style = getPetStyle('mqmz-retro-pixel')
    expect(style.name).toBe('复古像素')
    expect(style.version).toBe(14)
    expect(style.source.commonSuffix).toContain('48–72 个逻辑像素')
    expect(style.source.commonSuffix).toContain('桌宠显示尺寸下仍能明显看出像素阶梯')
    expect(style.source.commonSuffix).toContain('1024×1024')
    expect(style.states.map(state => state.id)).toEqual([...petPoseIds])
    for (const id of petPoseIds) {
      const state = getPetStyleState(style, id)!
      expect(state.reference).toBe(id === 'base' ? 'photos' : 'base')
      for (const group of petSpeciesGroupIds) {
        const species = petSpeciesOptions.find(option => petSpeciesGroup(option) === group)
        const prompt = resolvePetStyleState(style, id, species)!.prompt
        expect(prompt).toContain('复古')
        expect(prompt).toContain('像素')
        expect(prompt).toContain('透明')
        expect(prompt).not.toMatch(/水彩|厚涂/)
      }
    }
    expect(getPetStyleState(style, 'focus')!.variants.mammal.prompt).toContain('闹钟')
    expect(getPetStyleState(style, 'music')!.variants.mammal.prompt).toContain('耳机')
  })

  test('fixes transparent Seedream parameters', () => {
    const { source } = getPetStyle()
    expect(source).toMatchObject({
      model: 'doubao-seedream-5-5-261028',
      size: '1K',
      background: 'transparent',
      outputFormat: 'png',
      sourceSize: 1024,
      displaySize: 448,
    })
    expect(source.padding).toBeCloseTo(0.08)
    expect(source.commonSuffix).toContain('透明')
    expect(source.baseSuffix).toContain('8%')
  })

  test('covers every species group on every pose', () => {
    const style = getPetStyle()
    for (const id of petPoseIds) {
      const state = getPetStyleState(style, id)
      expect(state).toBeDefined()
      expect(Object.keys(state!.variants).sort()).toEqual(
        [...petSpeciesGroupIds].sort(),
      )
      for (const group of petSpeciesGroupIds) {
        expect(state!.variants[group].prompt.length).toBeGreaterThan(60)
        expect(state!.variants[group].label.length).toBeGreaterThan(0)
      }
    }
  })

  test('keeps prompts free of the built-in cat identity', () => {
    const style = getPetStyle()
    for (const id of petPoseIds) {
      const state = getPetStyleState(style, id)!
      for (const group of petSpeciesGroupIds)
        expect(state.variants[group].prompt).not.toMatch(
          /布偶|ragdoll|蓝眼睛|奶白色/i,
        )
    }
  })

  test('every resolved prompt carries the shared transparency rules', () => {
    const style = getPetStyle()
    for (const id of petPoseIds) {
      for (const group of petSpeciesGroupIds) {
        const species = petSpeciesOptions.find(
          (option) => petSpeciesGroup(option) === group,
        )
        const resolved = resolvePetStyleState(style, id, species)
        expect(resolved).toBeDefined()
        expect(resolved!.prompt).toContain('透明')
        if (id === 'base') expect(resolved!.prompt).toContain('8%')
        else expect(resolved!.prompt).toContain('镜头距离不变')
      }
    }
  })

  test('asks every pose to preserve the reference subject without naming accessories', () => {
    const style = getPetStyle()
    expect(style.version).toBe(16)
    for (const id of petPoseIds) {
      for (const group of petSpeciesGroupIds) {
        const species = petSpeciesOptions.find(
          (option) => petSpeciesGroup(option) === group,
        )
        const prompt = resolvePetStyleState(style, id, species)!.prompt
        expect(prompt).toContain('保留参考主体的身份辨识度、配色和标志性特征')
        expect(prompt).not.toMatch(/衣服|项圈|配饰|脚环|背带|换装/)
        expect(prompt).not.toContain('宠物')
      }
    }
    expect(getPetStyleState(style, 'focus')!.variants.mammal.prompt).toContain('闹钟')
    expect(getPetStyleState(style, 'music')!.variants.mammal.prompt).toContain('耳机')
  })

  test('only base generation designs proportions; derived states lock the existing geometry', () => {
    for (const style of listPetStyles()) {
      for (const species of petSpeciesOptions) {
        const base = resolvePetStyleState(style, 'base', species)!.prompt
        expect(base).toContain('紧凑可爱的 Q 版卡通比例')
        for (const id of petPoseIds.filter(id => id !== 'base')) {
          const prompt = resolvePetStyleState(style, id, species)!.prompt
          expect(prompt).toContain('图 1 是已经定稿的基础形象')
          expect(prompt).toContain('头部自身的尺寸')
          expect(prompt).toContain('不为道具缩小、放大或重新居中角色')
          expect(prompt).not.toContain('设计为紧凑可爱的 Q 版卡通比例')
          expect(prompt).not.toContain('45%–50%')
          expect(prompt).not.toContain('完整居中')
        }
      }
    }
  })

  test('both styles establish full but uncropped base framing without inventing volume', () => {
    for (const style of listPetStyles()) {
      for (const species of petSpeciesOptions) {
        const base = resolvePetStyleState(style, 'base', species)!.prompt
        expect(base).toContain('主体最长边占画布约 80%–88%')
        expect(base).toContain('不为增加体积凭空添加新部件')
        expect(base).toContain('不贴边、不裁切、不拉伸')
        expect(base).toContain('不强迫不同身体结构变成同一个正方形')
        const derived = resolvePetStyleState(style, 'music', species)!.prompt
        expect(derived).not.toContain('80%–88%')
        expect(derived).toContain('角色在画布中的占比和镜头距离不变')
      }
    }
  })

  test('every base pose converts jumping references to a stable resting pose', () => {
    for (const style of listPetStyles()) {
      for (const group of petSpeciesGroupIds) {
        const base = getPetStyleState(style, 'base')!.variants[group].prompt
        expect(base).toContain('即使参考图中的主体正在跳跃')
        expect(base).toContain('自然稳定的静止姿态')
        expect(base).toContain('水生角色可自然悬停')
        expect(getPetStyleState(style, 'lifted')!.variants[group].prompt).not.toContain('即使参考图中的主体正在跳跃')
      }
    }
  })

  test('standing characters keep their pose with the clock beside their feet', () => {
    for (const style of listPetStyles()) {
      const focus = getPetStyleState(style, 'focus')!
      for (const group of ['human', 'robot', 'cartoon'] as const) {
        const prompt = focus.variants[group].prompt
        expect(prompt).toContain('脚边一侧')
        expect(prompt).toContain('不弯腰、不拿钟也不触碰闹钟')
        expect(style.source.poseSuffix).toContain('锁定角色的头部大小、头身比例')
      }
    }
  })

  test('focus keeps the base subject size when adding a clock for every group', () => {
    for (const style of listPetStyles()) {
      for (const group of petSpeciesGroupIds) {
        const prompt = getPetStyleState(style, 'focus')!.variants[group].prompt
        expect(prompt).toContain('主体宽高保持不变')
        expect(prompt).toContain('不要为了容纳闹钟缩小主体')
        expect(prompt).toContain('空间不足时进一步缩小闹钟')
      }
      expect(getPetStyleState(style, 'focus')!.variants.aquatic.prompt).not.toContain('鱼的正下方')
    }
  })

  test('standing character base images use compact proportions', () => {
    for (const style of listPetStyles()) {
      const base = getPetStyleState(style, 'base')!
      for (const group of ['human', 'robot', 'cartoon'] as const) {
        expect(base.variants[group].prompt).toContain('约 2–2.2 头身比例')
        expect(base.variants[group].prompt).toContain('比例优先于原图的身体形状')
        expect(base.variants[group].prompt).toContain('45%–50%')
        expect(base.variants[group].prompt).toContain('不继承其修长的头身比例')
        expect(base.variants[group].prompt).toContain('整体主轮廓要宽而饱满')
        expect(base.variants[group].prompt).toContain('不靠延长尾巴')
        expect(base.variants[group].prompt).toContain('不横向拉伸原图')
      }
    }
  })
})

describe('species-aware pose wording', () => {
  const style = getPetStyle()

  test.each([
    ['机器人', '机械结构'],
    ['人物', '脸型'],
    ['卡通形象', '卡通角色'],
  ] as const)('%s keeps its character traits in all six poses', (species, detail) => {
    for (const id of petPoseIds) {
      const prompt = resolvePetStyleState(style, id, species)!.prompt
      expect(prompt).toContain(detail)
      expect(prompt).not.toMatch(/毛感柔软|前爪|兽耳|不要出现手、人/)
    }
  })

  test('mammals keep the sitting, fur and paw wording', () => {
    const prompt = getPetStyleState(style, 'base')!.variants.mammal.prompt
    expect(prompt).toContain('坐姿')
    expect(prompt).toContain('毛感柔软')
    expect(prompt).toContain('前爪')
  })

  test('a fish is asked for scales and fins, never fur or paws', () => {
    const prompt = getPetStyleState(style, 'base')!.variants.aquatic.prompt
    expect(prompt).toContain('鳞片')
    expect(prompt).toContain('鱼鳍')
    expect(prompt).toContain('头朝向观众')
    expect(prompt).toContain('侧转约 3/4')
    expect(prompt).not.toContain('毛感柔软')
    expect(prompt).not.toContain('前爪')
    expect(prompt).not.toContain('坐姿')
  })

  test('birds switch fur wording to feathers', () => {
    const prompt = getPetStyleState(style, 'base')!.variants.bird.prompt
    expect(prompt).toContain('羽毛')
    expect(prompt).not.toContain('毛感柔软')
    expect(prompt).not.toContain('前爪')
  })

  test('reptiles and arthropods switch fur wording to scales and shell', () => {
    const reptile = getPetStyleState(style, 'base')!.variants.reptile.prompt
    expect(reptile).toContain('鳞片')
    expect(reptile).toContain('蛇没有四肢')
    expect(reptile).not.toContain('毛感柔软')

    const arthropod = getPetStyleState(style, 'base')!.variants.arthropod.prompt
    expect(arthropod).toContain('甲壳')
    expect(arthropod).toContain('步足')
    expect(arthropod).not.toContain('毛感柔软')
  })

  test('every non-mammal base prompt forbids the fur body plan', () => {
    const base = getPetStyleState(style, 'base')!
    for (const group of petSpeciesGroupIds.filter(
      (value) => ['bird', 'reptile', 'arthropod', 'aquatic', 'other'].includes(value),
    )) {
      const prompt = base.variants[group].prompt
      expect(prompt).toMatch(/不要[^。]*毛|而不是哺乳动物的毛/)
    }
  })

  test('legless species are told not to grow limbs', () => {
    const reptile = getPetStyleState(style, 'base')!.variants.reptile.prompt
    expect(reptile).toContain('有几条腿就画几条腿')
    const focus = getPetStyleState(style, 'focus')!.variants.reptile.prompt
    expect(focus).toContain('不要凭空长出腿')
  })

  test('eyeless species get a motion frame instead of a blink', () => {
    expect(getPetStyleState(style, 'blink')!.variants.aquatic.label).toBe('微动')
    expect(
      getPetStyleState(style, 'blink')!.variants.arthropod.label,
    ).toBe('微动')
    expect(getPetStyleState(style, 'blink')!.variants.aquatic.prompt).toContain(
      '鱼没有眼睑',
    )
    expect(
      getPetStyleState(style, 'blink')!.variants.arthropod.prompt,
    ).toContain('节肢动物没有眼睑')
  })

  test('unknown or empty species fall back to the neutral wording', () => {
    const resolved = resolvePetStyleState(style, 'base', '')
    expect(resolved?.label).toBe('基础')
    expect(resolved?.prompt).toContain('不要把它画成猫或狗')
    expect(resolvePetStyleState(style, 'base', '其他')?.prompt).toBe(
      resolved?.prompt,
    )
  })
})
