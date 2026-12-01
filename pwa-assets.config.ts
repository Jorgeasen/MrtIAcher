import { defineConfig } from '@vite-pwa/assets-generator/config';

const background = '#4f46e5';

export default defineConfig({
  preset: {
    transparent: {
      sizes: [192, 512],
      favicons: [],
    },
    maskable: { sizes: [512], padding: 0.2, resizeOptions: { background } },
    apple: { sizes: [180], padding: 0, resizeOptions: { background } },
    assetName: (type, size) => {
      if (type === 'transparent') return `icon-${size.width}.png`;
      if (type === 'maskable') return `maskable-${size.width}.png`;
      return `apple-touch-icon-${size.width}.png`;
    },
  },
  images: ['public/icons/icon.svg'],
});
