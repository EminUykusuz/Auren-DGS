-- 016: SAT (Digital SAT) desteği. Yanlış puan götürmez: bölüm neti = doğru sayısı. Bölüm anahtarları: reading (54 soru), math (44 soru).
-- Yinelenebilir: kısıtlar adıyla bulunup yeniden kurulur (010_lgs.sql ile aynı desen).

-- 1) Aktif mod ve hazırlık türü
IF EXISTS (SELECT 1 FROM sys.check_constraints WHERE name = 'CK_Users_ExamMode') ALTER TABLE dbo.Users DROP CONSTRAINT CK_Users_ExamMode;
ALTER TABLE dbo.Users ADD CONSTRAINT CK_Users_ExamMode CHECK (ExamMode IN ('DGS','YKS','LGS','SAT'));
GO
IF EXISTS (SELECT 1 FROM sys.check_constraints WHERE name = 'CK_Users_ExamTrack') ALTER TABLE dbo.Users DROP CONSTRAINT CK_Users_ExamTrack;
ALTER TABLE dbo.Users ADD CONSTRAINT CK_Users_ExamTrack CHECK (ExamTrack IN ('DGS','YKS','LGS','SAT','BOTH'));
GO
IF COL_LENGTH('dbo.Users', 'SatExamDate') IS NULL ALTER TABLE dbo.Users ADD SatExamDate DATE NULL;
GO

-- 2) Kurumun hazırlık türü (VARCHAR(4): 'SAT' sığar)
IF EXISTS (SELECT 1 FROM sys.check_constraints WHERE name = 'CK_Inst_Track') ALTER TABLE dbo.Institutions DROP CONSTRAINT CK_Inst_Track;
ALTER TABLE dbo.Institutions ADD CONSTRAINT CK_Inst_Track CHECK (ExamTrack IN ('DGS','YKS','LGS','SAT','BOTH'));
GO

-- 3) Deneme bölümü, çalışma ve ilerleme tabloları
IF EXISTS (SELECT 1 FROM sys.check_constraints WHERE name = 'CK_TE_Part') ALTER TABLE dbo.TrialExams DROP CONSTRAINT CK_TE_Part;
ALTER TABLE dbo.TrialExams ADD CONSTRAINT CK_TE_Part CHECK (
  (ExamType = 'DGS' AND ExamPart = 'DGS') OR (ExamType = 'YKS' AND ExamPart IN ('TYT','AYT')) OR (ExamType = 'LGS' AND ExamPart = 'LGS') OR (ExamType = 'SAT' AND ExamPart = 'SAT'));
GO
IF EXISTS (SELECT 1 FROM sys.check_constraints WHERE name = 'CK_SS_Type') ALTER TABLE dbo.StudySessions DROP CONSTRAINT CK_SS_Type;
ALTER TABLE dbo.StudySessions ADD CONSTRAINT CK_SS_Type CHECK (ExamType IN ('DGS','YKS','LGS','SAT'));
GO
IF EXISTS (SELECT 1 FROM sys.check_constraints WHERE name = 'CK_SP_Type') ALTER TABLE dbo.SubjectProgress DROP CONSTRAINT CK_SP_Type;
ALTER TABLE dbo.SubjectProgress ADD CONSTRAINT CK_SP_Type CHECK (ExamType IN ('DGS','YKS','LGS','SAT'));
GO

-- 4) Bölüm neti: 4 yanlış 1 doğru (DGS/YKS), 3 yanlış 1 doğru (LGS) ya da yanlış götürmez (SAT: Net = Doğru).
-- Hangi kuralın geçerli olduğunu uygulama katmanı sınav türüne göre kilitler; kısıt yalnız biçimi korur.
IF EXISTS (SELECT 1 FROM sys.check_constraints WHERE name = 'CK_TES_Net') ALTER TABLE dbo.TrialExamSections DROP CONSTRAINT CK_TES_Net;
ALTER TABLE dbo.TrialExamSections ADD CONSTRAINT CK_TES_Net CHECK (
  Net = Correct - Wrong * 0.25 OR ABS(Net - (Correct - Wrong / 3.0)) <= 0.005 OR Net = Correct);
GO
