import photoPlaceholder from '../assets/photo-placeholder.png';

export const site = {
  name: '彭雨',
  role: '毕业生',
  tagline: '一个程序员',
  city: '岳阳',
  email: '1318343031@qq.com',
  github: 'https://github.com/Aimer0810?tab=repositories',

  description: '彭雨的个人网站：做过的项目、写过的文章，还有一些还没想好怎么归类的东西。',

  photo: {
    src: photoPlaceholder,
    alt: '[彭雨的照片占位，替换成真实照片时请同步修改 alt]',
    caption: '这是我',
  },

  intro: {
    before: '毕业生，一个程序员，',
    highlight: '写点东西',
    after: '。这里放着做过的项目、写过的文章，和一些还没想好怎么归类的东西。',
  },

  aboutLead: '这里放着做过的项目、写过的文章，和一些还没想好怎么归类的东西。',

  stickyNotes: [
    '站点施工中，\n欢迎提前围观~',
    '项目、文章、照片\n还在慢慢补。',
    '桌面有点乱，\n但东西都在这儿。',
  ],

  // 未提供前保持 [占位]；拿到真实经历和工具后直接替换这里的数组即可。
  experiences: [
    {
      period: '[时间占位]',
      title: '[经历占位]',
      description: '[学校、工作或项目经历，之后替换。]',
    },
  ],
  tools: ['[工具占位]', '[工具占位]', '[工具占位]'],
};
