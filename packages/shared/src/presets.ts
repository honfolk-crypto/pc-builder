import type { Category } from './types';

/** A ready-made starting build. Parts are catalogue slugs; a test checks they exist and pass every compatibility check. */
export interface PresetBuild {
  id: string;
  name: string;
  /** One sentence on who it suits. */
  blurb: string;
  parts: Partial<Record<Category, string>>;
}

export const PRESET_BUILDS: PresetBuild[] = [
  {
    id: 'budget-1080p',
    name: 'Budget 1080p gaming',
    blurb: 'A 6-core AM5 PC with a 16 GB Radeon card for 1080p gaming, on a platform with room to upgrade the CPU later.',
    parts: {
      case: 'case-fractal-design-pop-2-air',
      mobo: 'mobo-msi-pro-b650m-a-wifi',
      cpu: 'cpu-amd-ryzen-5-7600',
      cool: 'cool-thermalright-peerless-assassin-120-se',
      ram: 'ram-crucial-32gb-2-16gb-ddr5-5600-cl46',
      gpu: 'gpu-sapphire-pulse-radeon-rx-9060-xt-16gb',
      stor: 'stor-crucial-p310-1tb',
      psu: 'psu-msi-mag-a750gl-pcie5',
      mon: 'mon-aoc-24g4x',
    },
  },
  {
    id: 'cheapest-am4',
    name: 'Low-cost 1080p (AM4)',
    blurb: 'A low-cost 1080p gaming PC: a 6-core Ryzen 5 5600 on the older AM4 platform with DDR4 memory and an RTX 5060.',
    parts: {
      case: 'case-deepcool-cc560-v2',
      mobo: 'mobo-asrock-b550m-pro4',
      cpu: 'cpu-amd-ryzen-5-5600',
      cool: 'cool-be-quiet-pure-rock-2',
      ram: 'ram-kingston-fury-beast-32gb-2-16gb-ddr4-3200-cl16',
      gpu: 'gpu-zotac-gaming-geforce-rtx-5060-twin-edge-plus',
      stor: 'stor-crucial-p3-plus-1tb',
      psu: 'psu-corsair-cx650',
      mon: 'mon-aoc-24g4x',
    },
  },
  {
    id: 'budget-intel',
    name: 'Budget Intel 1080p',
    blurb: 'A 10-core Core Ultra 5 225F and a 16 GB RTX 5060 Ti for 1080p gaming on Intel\'s current platform.',
    parts: {
      case: 'case-deepcool-cc560-v2',
      mobo: 'mobo-msi-pro-b860m-a-wifi',
      cpu: 'cpu-intel-core-ultra-5-225f',
      cool: 'cool-deepcool-ak400',
      ram: 'ram-crucial-32gb-2-16gb-ddr5-5600-cl46',
      gpu: 'gpu-asus-dual-geforce-rtx-5060-ti-16gb-oc',
      stor: 'stor-crucial-p310-1tb',
      psu: 'psu-msi-mag-a650bn-pcie5-iii',
      mon: 'mon-asus-tuf-gaming-vg249q3a',
    },
  },
  {
    id: 'mid-1440p',
    name: '1440p gaming',
    blurb: 'A Ryzen 7 7800X3D and RX 9070 XT for high-refresh 1440p gaming.',
    parts: {
      case: 'case-lian-li-lancool-216',
      mobo: 'mobo-msi-mag-b650-tomahawk-wifi',
      cpu: 'cpu-amd-ryzen-7-7800x3d',
      cool: 'cool-arctic-liquid-freezer-iii-360',
      ram: 'ram-corsair-vengeance-32gb-2-16gb-ddr5-6000-cl30',
      gpu: 'gpu-sapphire-pulse-radeon-rx-9070-xt',
      stor: 'stor-samsung-990-pro-2tb',
      psu: 'psu-corsair-rm850e',
      mon: 'mon-msi-mag-274qrf-qd-e2',
    },
  },
  {
    id: 'high-4k',
    name: '4K high end',
    blurb: 'A Ryzen 7 9800X3D and RTX 5090 for 4K at high refresh rates, on a 1000 W power supply.',
    parts: {
      case: 'case-lian-li-lancool-iii',
      mobo: 'mobo-msi-mpg-x870e-carbon-wifi',
      cpu: 'cpu-amd-ryzen-7-9800x3d',
      cool: 'cool-arctic-liquid-freezer-iii-360',
      ram: 'ram-corsair-vengeance-64gb-2-32gb-ddr5-6000-cl30',
      gpu: 'gpu-nvidia-geforce-rtx-5090-founders-edition',
      stor: 'stor-samsung-9100-pro-2tb',
      psu: 'psu-msi-mpg-a1000g-pcie5',
      mon: 'mon-msi-mpg-321urx-qd-oled',
    },
  },
  {
    id: 'intel-creator',
    name: 'Intel work and play',
    blurb: 'A 20-core Core Ultra 7 with 64 GB of memory for video editing and 3D work, cooled by a large air cooler.',
    parts: {
      case: 'case-fractal-design-north-xl',
      mobo: 'mobo-msi-pro-z890-a-wifi',
      cpu: 'cpu-intel-core-ultra-7-265k',
      cool: 'cool-noctua-nh-d15-g2',
      ram: 'ram-kingston-fury-beast-64gb-2-32gb-ddr5-6000',
      gpu: 'gpu-msi-geforce-rtx-5070-ti-16g-shadow-3x-oc',
      stor: 'stor-wd-black-sn850x-2tb',
      psu: 'psu-corsair-rm850e',
      mon: 'mon-dell-27-plus-4k-s2725qs',
    },
  },
  {
    id: 'small-itx',
    name: 'Small form factor',
    blurb: 'A Mini-ITX build in a compact case with an SFX power supply and a low-profile cooler.',
    parts: {
      case: 'case-cooler-master-nr200p',
      mobo: 'mobo-msi-mpg-b650i-edge-wifi',
      cpu: 'cpu-amd-ryzen-7-9700x',
      cool: 'cool-noctua-nh-l9a-am5',
      ram: 'ram-corsair-vengeance-32gb-2-16gb-ddr5-6000-cl30',
      gpu: 'gpu-nvidia-geforce-rtx-5070-founders-edition',
      stor: 'stor-samsung-990-evo-plus-2tb',
      psu: 'psu-corsair-sf750',
      mon: 'mon-samsung-odyssey-oled-g6-g60sd',
    },
  },
];
