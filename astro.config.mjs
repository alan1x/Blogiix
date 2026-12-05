import { defineConfig } from 'astro/config';
import { unified } from '@astrojs/markdown-remark';
import mdx from '@astrojs/mdx';
import react from '@astrojs/react';
import remarkMath from 'remark-math';
import rehypeKatex from 'rehype-katex';

export default defineConfig({
  output: 'static',
  site: process.env.SITE_URL,
  base: process.env.BASE_PATH ?? '/',
  trailingSlash: 'always',
  integrations: [mdx(), react()],
  markdown: {
    processor: unified({
      remarkPlugins: [remarkMath],
      rehypePlugins: [[rehypeKatex, {
        strict: error => error === 'htmlExtension' ? 'ignore' : 'error',
        throwOnError: true,
        macros: {
          '\\conceptA': '\\htmlClass{concept-link term-a}{\\colorbox{transparent}{\\(\\displaystyle #1\\)}}',
          '\\conceptB': '\\htmlClass{concept-link term-b}{\\colorbox{transparent}{\\(\\displaystyle #1\\)}}',
          '\\conceptC': '\\htmlClass{concept-link term-c}{\\colorbox{transparent}{\\(\\displaystyle #1\\)}}',
        },
        trust: context => context.command === '\\htmlClass'
          && /^concept-link term-[abc]$/.test(context.class),
      }]],
    }),
  },
});
