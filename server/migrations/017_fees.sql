-- 017: Kurum ücret takibi. Öğrencinin ücret planı (toplam + taksit), tahsilatlar (makbuz numaralı) ve veli bilgisi.
-- Yinelenebilir. FeePayments.InstitutionId'de FK yok (Users üzerinden zaten kademeli silinir; çoklu kademeli yol oluşmasın).

IF OBJECT_ID(N'dbo.StudentFees') IS NULL
CREATE TABLE dbo.StudentFees (
  UserId        INT NOT NULL CONSTRAINT PK_StudentFees PRIMARY KEY CONSTRAINT FK_SF_User REFERENCES dbo.Users(Id) ON DELETE CASCADE,
  InstitutionId INT NOT NULL,
  TotalFee      DECIMAL(12,2) NOT NULL CONSTRAINT DF_SF_Total DEFAULT 0 CONSTRAINT CK_SF_Total CHECK (TotalFee >= 0),
  Installments  INT NOT NULL CONSTRAINT DF_SF_Inst DEFAULT 1 CONSTRAINT CK_SF_Inst CHECK (Installments BETWEEN 1 AND 24),
  FirstDueDate  DATE NULL,
  ParentName    NVARCHAR(80) NULL,
  ParentPhone   NVARCHAR(20) NULL,
  Phone         NVARCHAR(20) NULL,
  Note          NVARCHAR(300) NULL,
  UpdatedAt     DATETIME2 NOT NULL CONSTRAINT DF_SF_At DEFAULT SYSUTCDATETIME()
);
GO
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'IX_SF_Inst' AND object_id = OBJECT_ID(N'dbo.StudentFees'))
  CREATE INDEX IX_SF_Inst ON dbo.StudentFees(InstitutionId);
GO

IF OBJECT_ID(N'dbo.FeePayments') IS NULL
CREATE TABLE dbo.FeePayments (
  Id            INT IDENTITY(1,1) PRIMARY KEY,
  InstitutionId INT NOT NULL,
  UserId        INT NOT NULL CONSTRAINT FK_FP_User REFERENCES dbo.Users(Id) ON DELETE CASCADE,
  ReceiptNo     INT NOT NULL,
  Amount        DECIMAL(12,2) NOT NULL CONSTRAINT CK_FP_Amount CHECK (Amount > 0),
  PaidAt        DATE NOT NULL,
  Method        VARCHAR(10) NOT NULL CONSTRAINT DF_FP_Method DEFAULT 'nakit' CONSTRAINT CK_FP_Method CHECK (Method IN ('nakit','havale','kart','diger')),
  Note          NVARCHAR(200) NULL,
  CreatedBy     INT NULL,
  CreatedByName NVARCHAR(80) NULL,
  CreatedAt     DATETIME2 NOT NULL CONSTRAINT DF_FP_At DEFAULT SYSUTCDATETIME(),
  VoidedAt      DATETIME2 NULL,
  VoidReason    NVARCHAR(200) NULL
);
GO
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'UX_FP_Receipt' AND object_id = OBJECT_ID(N'dbo.FeePayments'))
  CREATE UNIQUE INDEX UX_FP_Receipt ON dbo.FeePayments(InstitutionId, ReceiptNo);
GO
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'IX_FP_User' AND object_id = OBJECT_ID(N'dbo.FeePayments'))
  CREATE INDEX IX_FP_User ON dbo.FeePayments(UserId, PaidAt DESC);
GO
