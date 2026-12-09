import React, { useState, useRef, useEffect } from 'react';
import {
  X,
  Send,
  Sparkles,
  Bot,
  ArrowRight,
  Loader2,
  ShoppingBag,
  Lock,
  LogIn,
  ShieldCheck,
} from 'lucide-react';
import { graphqlQuery } from '../services/api';
import { AI_CHAT } from '../services/graphqlQueries';

// Lightweight Markdown formatter for **bold** and bullet lists
function renderFormattedText(text) {
  if (!text) return null;
  const lines = String(text).split('\n');
  return lines.map((line, lineIdx) => {
    const trimmed = line.trim();
    const isBullet = trimmed.startsWith('- ') || trimmed.startsWith('* ') || trimmed.startsWith('• ');
    const cleanLine = isBullet ? trimmed.slice(2) : line;

    // Split by **bold** segments
    const parts = cleanLine.split(/(\*\*.*?\*\*)/g);
    const renderedParts = parts.map((part, pIdx) => {
      if (part.startsWith('**') && part.endsWith('**') && part.length > 4) {
        return <strong key={pIdx}>{part.slice(2, -2)}</strong>;
      }
      return <React.Fragment key={pIdx}>{part}</React.Fragment>;
    });

    if (isBullet) {
      return (
        <div
          key={lineIdx}
          style={{
            display: 'flex',
            alignItems: 'flex-start',
            gap: '8px',
            marginTop: '4px',
            paddingLeft: '4px',
          }}
        >
          <span style={{ color: 'var(--primary)', fontWeight: '900' }}>•</span>
          <span>{renderedParts}</span>
        </div>
      );
    }

    return (
      <div key={lineIdx} style={{ minHeight: trimmed ? 'auto' : '8px' }}>
        {renderedParts}
      </div>
    );
  });
}

export default function AiChatbotModal({
  isOpen,
  onClose,
  onSelectBook,
  onBorrowClick,
  user,
  onRequireLogin,
}) {
  const [messages, setMessages] = useState([
    {
      sender: 'ai',
      text: 'Xin chào! Mình là **Trợ lý Tư vấn Sách & CSKH 24/7** của **SmartLibrary**.\n\nMình có thể giúp bạn ngay:\n- **Gợi ý sách giấy & Ebook theo nhu cầu, thể loại & ngân sách** (dùng dữ liệu kho thật)\n- **Hướng dẫn đặt mượn & thanh toán SePay VietQR** duyệt tự động 2.000đ/ngày\n- **Giải đáp chính sách**: gia hạn, quá hạn, đổi trả, hỏng/mất sách, sự cố chuyển khoản hoặc kiểm tra phiếu mượn của bạn',
      books: [],
      topics: [
        'Gợi ý sách Lập trình & AI giá dưới 200k',
        'Hướng dẫn đặt mượn & thanh toán SePay',
        'Chính sách đổi trả, quá hạn & hỏng mất sách',
        'Chuyển khoản SePay chưa duyệt phải làm sao?',
        'Kiểm tra sách tôi đang mượn & hạn trả',
      ],
    },
  ]);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const messagesEndRef = useRef(null);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, loading]);

  const handleSend = async (textToSend) => {
    if (!user) {
      if (onRequireLogin) onRequireLogin();
      return;
    }
    const text = textToSend || input;
    if (!text.trim() || loading) return;

    const userMsg = { sender: 'user', text };
    setMessages((prev) => [...prev, userMsg]);
    setInput('');
    setLoading(true);

    try {
      const data = await graphqlQuery(AI_CHAT, { message: text });
      const aiReply = data.aiChat;

      setMessages((prev) => [
        ...prev,
        {
          sender: 'ai',
          text: aiReply.reply,
          books: aiReply.recommendedBooks || [],
          topics: aiReply.suggestedTopics || [],
        },
      ]);
    } catch (err) {
      const errMsg = String(err?.message || '');
      const isAuthErr =
        errMsg.toLowerCase().includes('đăng nhập') ||
        errMsg.toLowerCase().includes('unauthorized') ||
        errMsg.toLowerCase().includes('forbidden') ||
        errMsg.toLowerCase().includes('access denied');
      setMessages((prev) => [
        ...prev,
        {
          sender: 'ai',
          text: isAuthErr
            ? 'Phiên đăng nhập của bạn đã hết hạn hoặc bạn chưa đăng nhập. Vui lòng **đăng nhập lại** để tiếp tục trò chuyện cùng Trợ lý AI nhé!'
            : 'Xin lỗi, hiện tại kết nối AI đang gián đoạn. Bạn vui lòng thử lại sau giây lát hoặc liên hệ Quản trị viên để được hỗ trợ nhé!',
        },
      ]);
    } finally {
      setLoading(false);
    }
  };

  if (!isOpen) return null;

  return (
    <div
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 110,
        background: 'rgba(15, 23, 42, 0.68)',
        backdropFilter: 'blur(8px)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: '16px',
      }}
    >
      <div
        className="animate-fade-in"
        style={{
          width: '100%',
          maxWidth: '720px',
          height: '84vh',
          display: 'flex',
          flexDirection: 'column',
          overflow: 'hidden',
          position: 'relative',
          background: 'var(--bg-card)',
          borderRadius: '20px',
          boxShadow: 'var(--shadow-xl)',
          border: '1px solid var(--border)',
          color: 'var(--text-main)',
        }}
      >
        {/* Header */}
        <div
          style={{
            padding: '16px 24px',
            borderBottom: '1px solid var(--border)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            background: 'var(--bg-elevated)',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
            <div
              style={{
                background: 'var(--primary)',
                width: '40px',
                height: '40px',
                borderRadius: '12px',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                color: 'white',
                boxShadow: 'var(--shadow-sm)',
              }}
            >
              <Sparkles size={20} />
            </div>
            <div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <h3
                  className="editorial-heading"
                  style={{
                    fontSize: '1.15rem',
                    fontWeight: '700',
                    color: 'var(--text-main)',
                    margin: 0,
                  }}
                >
                  Trợ Lý Thư Viện AI
                </h3>
                <span className="badge badge-primary" style={{ fontSize: '0.68rem', padding: '2px 8px' }}>
                  AI LIBRARIAN
                </span>
              </div>
              <p
                style={{
                  fontSize: '0.78rem',
                  color: 'var(--primary-text)',
                  margin: 0,
                  fontWeight: '600',
                }}
              >
                {user
                  ? `Xin chào ${user.fullName || user.email} • Tư vấn sách & Ebook 24/7`
                  : 'Đăng nhập tài khoản để nhận tư vấn sách & hỗ trợ 24/7'}
              </p>
            </div>
          </div>

          <button
            onClick={onClose}
            style={{
              background: 'var(--bg-card)',
              border: '1px solid var(--border)',
              color: 'var(--text-muted)',
              cursor: 'pointer',
              padding: '6px',
              borderRadius: '50%',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
            }}
            title="Đóng cửa sổ chat"
          >
            <X size={18} />
          </button>
        </div>

        {/* Chat Body OR Login Gate */}
        {!user ? (
          <div
            style={{
              flex: 1,
              padding: '32px 24px',
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              justifyContent: 'center',
              textAlign: 'center',
              background: 'var(--bg-dark)',
              gap: '14px',
            }}
          >
            <div
              style={{
                width: '68px',
                height: '68px',
                borderRadius: '20px',
                background: 'linear-gradient(135deg, #c92127, #f7941d)',
                color: '#fff',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                boxShadow: '0 10px 26px rgba(201, 33, 39, 0.28)',
              }}
            >
              <Lock size={30} />
            </div>

            <h3 style={{ margin: 0, fontSize: '1.25rem', fontWeight: 900, color: 'var(--text-main)' }}>
              Đăng nhập để trò chuyện với Trợ lý AI
            </h3>

            <p
              style={{
                margin: 0,
                maxWidth: '430px',
                fontSize: '0.88rem',
                lineHeight: 1.6,
                color: 'var(--text-secondary)',
              }}
            >
              Để chống spam và giúp Trợ lý AI tư vấn chính xác theo nhu cầu, lịch sử mượn &amp; đơn VietQR riêng của bạn, vui lòng đăng nhập tài khoản SmartLibrary.
            </p>

            <div
              style={{
                width: '100%',
                maxWidth: '420px',
                background: 'var(--bg-card)',
                border: '1px solid var(--border)',
                borderRadius: '14px',
                padding: '14px 16px',
                textAlign: 'left',
                fontSize: '0.82rem',
                color: 'var(--text-secondary)',
                display: 'flex',
                flexDirection: 'column',
                gap: '8px',
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <Sparkles size={15} color="#f59e0b" />
                <span>Gợi ý sách giấy &amp; Ebook PDF theo đúng ngân sách và chuyên ngành</span>
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <ShieldCheck size={15} color="#10b981" />
                <span>Kiểm tra tức thì sách bạn đang mượn, hạn trả và mã thanh toán VietQR</span>
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <LogIn size={15} color="#3b82f6" />
                <span>Hỗ trợ đăng nhập nhanh 1 chạm bằng tài khoản Google</span>
              </div>
            </div>

            <button
              type="button"
              className="btn btn-primary"
              onClick={() => onRequireLogin && onRequireLogin()}
              style={{
                marginTop: '6px',
                padding: '12px 26px',
                fontSize: '0.94rem',
                fontWeight: 800,
                borderRadius: '12px',
                display: 'inline-flex',
                alignItems: 'center',
                gap: '8px',
              }}
            >
              <LogIn size={17} /> Đăng nhập / Đăng ký ngay
            </button>
          </div>
        ) : (
          <div
            style={{
              flex: 1,
              overflowY: 'auto',
              padding: '20px',
              display: 'flex',
              flexDirection: 'column',
              gap: '18px',
              background: 'var(--bg-dark)',
            }}
          >
            {messages.map((msg, index) => (
              <div
                key={index}
                style={{
                  display: 'flex',
                  gap: '12px',
                  alignSelf: msg.sender === 'user' ? 'flex-end' : 'flex-start',
                  maxWidth: '85%',
                }}
              >
                {msg.sender === 'ai' && (
                  <div
                    style={{
                      background: 'var(--primary)',
                      width: '34px',
                      height: '34px',
                      borderRadius: '50%',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      flexShrink: 0,
                      color: 'white',
                      boxShadow: 'var(--shadow-sm)',
                    }}
                  >
                    <Bot size={18} />
                  </div>
                )}

                <div style={{ flex: 1 }}>
                  <div
                    style={{
                      padding: '14px 18px',
                      borderRadius: '16px',
                      background: msg.sender === 'user' ? 'var(--primary)' : 'var(--bg-card)',
                      border: msg.sender === 'user' ? 'none' : '1px solid var(--border)',
                      color: msg.sender === 'user' ? '#ffffff' : 'var(--text-main)',
                      fontSize: '0.9rem',
                      lineHeight: '1.65',
                      boxShadow: 'var(--shadow-sm)',
                    }}
                  >
                    {renderFormattedText(msg.text)}
                  </div>

                  {/* Sách được đề xuất kèm theo từ kho sách */}
                  {msg.books && msg.books.length > 0 && (
                    <div style={{ marginTop: '14px', display: 'flex', flexDirection: 'column', gap: '8px' }}>
                      <div
                        style={{
                          fontSize: '0.75rem',
                          fontWeight: '800',
                          color: 'var(--primary-text)',
                          textTransform: 'uppercase',
                          letterSpacing: '0.04em',
                        }}
                      >
                        TÀI LIỆU KHUYÊN ĐỌC TỪ KHO THƯ VIỆN
                      </div>

                      <div
                        style={{
                          display: 'grid',
                          gridTemplateColumns: 'repeat(auto-fill, minmax(min(100%, 240px), 1fr))',
                          gap: '10px',
                        }}
                      >
                        {msg.books.map((b) => {
                          const isAvail = (b.availableCopies ?? 1) > 0;
                          return (
                            <div
                              key={b.id}
                              onClick={() => {
                                if (onSelectBook) onSelectBook(b);
                                onClose();
                              }}
                              className="card-hover-lift"
                              style={{
                                background: 'var(--bg-card)',
                                border: '1px solid var(--border)',
                                padding: '10px 12px',
                                borderRadius: '10px',
                                cursor: 'pointer',
                                display: 'flex',
                                alignItems: 'center',
                                gap: '10px',
                              }}
                            >
                              <img
                                src={b.coverImage || 'https://images.unsplash.com/photo-1544716278-ca5e3f4abd8c?w=100'}
                                alt={b.title}
                                style={{ width: '44px', height: '60px', objectFit: 'cover', borderRadius: '5px', flexShrink: 0 }}
                              />
                              <div style={{ overflow: 'hidden', flex: 1 }}>
                                <div style={{ fontSize: '0.8rem', fontWeight: '800', color: 'var(--text-main)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                                  {b.title}
                                </div>
                                <div style={{ fontSize: '0.72rem', color: 'var(--primary)', fontWeight: '800', marginTop: '2px' }}>
                                  {b.price ? `${Number(b.price).toLocaleString('vi-VN')}đ` : 'Thuê 2.000đ/ngày'} • ⭐ {b.rating || 4.8}
                                </div>
                                <div style={{ fontSize: '0.68rem', color: isAvail ? '#0f9d58' : '#dc2626', fontWeight: '700', marginTop: '2px' }}>
                                  {isAvail ? `Còn ${b.availableCopies ?? 5} cuốn • ${b.shelfLocation || 'Khu A'}` : 'Tạm hết bản in'}
                                </div>
                                <div style={{ marginTop: '5px', display: 'flex', alignItems: 'center', gap: '8px' }}>
                                  <span style={{ fontSize: '0.68rem', color: 'var(--text-muted)', display: 'inline-flex', alignItems: 'center', gap: '3px', fontWeight: '600' }}>
                                    Chi tiết <ArrowRight size={10} />
                                  </span>
                                  {onBorrowClick && isAvail && (
                                    <button
                                      type="button"
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        onBorrowClick(b);
                                      }}
                                      style={{ border: 'none', background: '#c92127', color: '#fff', fontSize: '0.68rem', fontWeight: '800', padding: '3px 8px', borderRadius: '6px', cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: '3px' }}
                                    >
                                      <ShoppingBag size={10} /> Mượn ngay
                                    </button>
                                  )}
                                </div>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  {/* Các chủ đề gợi ý tiếp theo */}
                  {msg.topics && msg.topics.length > 0 && (
                    <div style={{ marginTop: '12px', display: 'flex', flexWrap: 'wrap', gap: '6px' }}>
                      {msg.topics.map((t, idx) => (
                        <span
                          key={idx}
                          onClick={() => handleSend(t)}
                          style={{
                            background: 'var(--primary-light)',
                            border: '1px solid var(--border)',
                            color: 'var(--primary)',
                            padding: '4px 10px',
                            borderRadius: '20px',
                            fontSize: '0.75rem',
                            fontWeight: '700',
                            cursor: 'pointer',
                            transition: 'all 0.15s ease',
                          }}
                        >
                          💡 {t}
                        </span>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            ))}

            {loading && (
              <div
                style={{
                  display: 'flex',
                  gap: '10px',
                  alignItems: 'center',
                  color: 'var(--primary)',
                  fontSize: '0.85rem',
                  fontWeight: '700',
                }}
              >
                <Loader2 size={18} className="animate-spin" />
                <span>Trợ lý AI đang suy luận và tra cứu kho sách...</span>
              </div>
            )}

            <div ref={messagesEndRef} />
          </div>
        )}

        {/* Input Bar */}
        <div
          style={{
            padding: '16px 20px',
            borderTop: '1px solid var(--border)',
            background: 'var(--bg-card)',
            display: 'flex',
            gap: '10px',
            alignItems: 'center',
          }}
        >
          <input
            type="text"
            className="input-field"
            disabled={!user}
            placeholder={
              user
                ? 'Hỏi Trợ lý AI về môn học, đồ án, giáo trình hoặc Ebook...'
                : 'Vui lòng đăng nhập để đặt câu hỏi với Trợ lý AI...'
            }
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') handleSend();
            }}
            style={{ flex: 1, padding: '12px 16px', fontSize: '0.875rem', opacity: user ? 1 : 0.65 }}
          />

          <button
            onClick={() => (user ? handleSend() : onRequireLogin && onRequireLogin())}
            disabled={user ? (!input.trim() || loading) : false}
            className="btn btn-primary"
            style={{
              padding: '12px 20px',
              borderRadius: '12px',
              display: 'flex',
              alignItems: 'center',
              gap: '6px',
            }}
          >
            {user ? (
              <>
                <Send size={16} /> Gửi
              </>
            ) : (
              <>
                <LogIn size={16} /> Đăng nhập
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  );
}
