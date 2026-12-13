import { motion } from 'framer-motion';
import { Code2, FileSearch, Lightbulb, PenLine } from 'lucide-react';

const CARDS = [
  { icon: Code2, title: 'Viết code', text: 'Giúp tôi viết một hàm JavaScript để loại bỏ phần tử trùng lặp trong mảng, kèm giải thích.' },
  { icon: FileSearch, title: 'Phân tích tài liệu', text: 'Tôi sẽ dán nội dung tài liệu vào đây. Hãy tóm tắt các ý chính và chỉ ra điểm cần lưu ý:\n\n' },
  { icon: Lightbulb, title: 'Giải thích kiến thức', text: 'Giải thích dễ hiểu cách hoạt động của blockchain cho người mới bắt đầu.' },
  { icon: PenLine, title: 'Sáng tạo nội dung', text: 'Viết giúp tôi một bài đăng ngắn, hấp dẫn để giới thiệu quán cà phê mới mở.' },
];

export default function Welcome({ onPick }: { onPick: (t: string) => void }) {
  return (
    <motion.div className="mx-auto flex min-h-full max-w-2xl flex-col items-center justify-center px-4 py-8 text-center" initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.4 }}>
      <h1 className="text-3xl font-bold tracking-tight md:text-4xl">Xin chào, tôi là <span className="bg-gradient-to-r from-brand to-brand2 bg-clip-text text-transparent">DuyAnhGPT</span></h1>
      <p className="mt-2 text-muted">Tôi có thể giúp bạn làm gì hôm nay?</p>
      <div className="mt-8 grid w-full grid-cols-1 gap-3 sm:grid-cols-2">
        {CARDS.map(({ icon: I, title, text }) => (
          <button key={title} onClick={() => onPick(text)} className="glass flex items-center gap-3 rounded-2xl p-4 text-left transition-colors hover:border-brand/50">
            <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-brand/15 text-brand2"><I size={20} /></span>
            <span className="font-semibold">{title}</span>
          </button>
        ))}
      </div>
    </motion.div>
  );
}
