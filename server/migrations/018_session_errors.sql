-- 018: Çalışma oturumlarında "neden yanlış yaptım" dağılımı (deneme hata nedenleriyle aynı anahtarlar). Tekrar çalıştırılabilir.
IF OBJECT_ID(N'dbo.StudySessionErrors') IS NULL
CREATE TABLE dbo.StudySessionErrors (
  SessionId INT NOT NULL,
  Reason    VARCHAR(10) NOT NULL,
  Cnt       INT NOT NULL,
  CONSTRAINT PK_SSE PRIMARY KEY (SessionId, Reason),
  CONSTRAINT FK_SSE_Session FOREIGN KEY (SessionId) REFERENCES dbo.StudySessions(Id) ON DELETE CASCADE,
  CONSTRAINT CK_SSE_Reason CHECK (Reason IN ('dikkat','islem','konu','sure','formul','diger')),
  CONSTRAINT CK_SSE_Cnt CHECK (Cnt BETWEEN 1 AND 5000)
);
