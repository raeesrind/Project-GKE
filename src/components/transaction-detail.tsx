"use client";

import * as React from "react";
import {
  AlertCircle,
  CheckCircle2,
  ChevronRight,
  Clock,
  Fingerprint,
  Globe,
  Hand,
  Laptop,
  Smartphone,
  Tablet,
  User,
  ShieldCheck,
  ShieldAlert,
} from "lucide-react";
import { scoreTransactionFraud } from "@/ai/flows/score-transaction-fraud";
import { generateFraudExplanation } from "@/ai/flows/generate-fraud-explanation";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { Skeleton } from "@/components/ui/skeleton";
import type { Transaction } from "@/lib/types";
import { useToast } from "@/hooks/use-toast";
import { format, parseISO } from 'date-fns';

interface TransactionDetailProps {
  transaction: Transaction;
  updateTransaction: (
    updatedTransaction: Partial<Transaction> & { id: string }
  ) => void;
}

export function TransactionDetail({
  transaction,
  updateTransaction,
}: TransactionDetailProps) {
  const [isScoring, setIsScoring] = React.useState(false);
  const [isExplaining, setIsExplaining] = React.useState(false);
  const [isClient, setIsClient] = React.useState(false);
  const { toast } = useToast();

  React.useEffect(() => {
    setIsClient(true);
  }, []);


  React.useEffect(() => {
    const getFraudScore = async () => {
      if (transaction.isScored) return;

      setIsScoring(true);
      try {
        const result = await scoreTransactionFraud({
          transactionData: JSON.stringify(transaction),
        });
        updateTransaction({
          id: transaction.id,
          fraudScore: result.fraudScore,
          isScored: true,
        });
      } catch (error) {
        console.error("Error scoring transaction:", error);
        toast({
          title: "Error",
          description: "Could not score transaction.",
          variant: "destructive",
        });
        updateTransaction({ id: transaction.id, isScored: true, fraudScore: 0 }); // Mark as scored to prevent retries
      } finally {
        setIsScoring(false);
      }
    };

    getFraudScore();
  }, [transaction.id, transaction.isScored, toast, updateTransaction]);

  React.useEffect(() => {
    const getExplanation = async () => {
      if (
        !transaction.isScored ||
        transaction.explanation ||
        typeof transaction.fraudScore !== "number" ||
        transaction.fraudScore < 0.4
      ) {
        return;
      }

      setIsExplaining(true);
      try {
        const transactionDetails = `Amount: $${transaction.amount}, From: ${transaction.sender.name}, To: ${transaction.recipient.name}, Location: ${transaction.location}, Device: ${transaction.device}, IP: ${transaction.ipAddress}`;
        const result = await generateFraudExplanation({
          transactionDetails,
          fraudScore: transaction.fraudScore,
          mlRulesTriggered: "High transaction amount from a new device/location.",
        });
        updateTransaction({ id: transaction.id, explanation: result.explanation });
      } catch (error) {
        console.error("Error generating explanation:", error);
        toast({
          title: "Error",
          description: "Could not generate fraud explanation.",
          variant: "destructive",
        });
      } finally {
        setIsExplaining(false);
      }
    };
    getExplanation();
  }, [transaction.id, transaction.isScored, transaction.fraudScore, transaction.explanation, transaction.amount, transaction.sender.name, transaction.recipient.name, transaction.location, transaction.device, transaction.ipAddress, toast, updateTransaction]);

  const fraudScore = transaction.fraudScore ?? 0;
  const scorePercentage = Math.round(fraudScore * 100);

  let progressColor = "bg-green-500";
  let scoreText = "Low Risk";
  let ScoreIcon = ShieldCheck;
  if (scorePercentage > 75) {
    progressColor = "bg-destructive";
    scoreText = "High Risk";
    ScoreIcon = ShieldAlert;
  } else if (scorePercentage > 40) {
    progressColor = "bg-accent";
    scoreText = "Medium Risk";
    ScoreIcon = ShieldAlert;
  }

  const getDeviceIcon = () => {
    switch (transaction.device) {
      case "Mobile":
        return <Smartphone className="h-4 w-4 text-muted-foreground" />;
      case "Desktop":
        return <Laptop className="h-4 w-4 text-muted-foreground" />;
      case "Tablet":
        return <Tablet className="h-4 w-4 text-muted-foreground" />;
    }
  };

  return (
    <div className="grid gap-6 lg:grid-cols-3">
      <div className="lg:col-span-2 space-y-6">
        <Card>
          <CardHeader>
            <CardTitle>Fraud Analysis</CardTitle>
            <CardDescription>
              AI-powered fraud score and explanation for this transaction.
            </CardDescription>
          </CardHeader>
          <CardContent>
            {isScoring ? (
              <div className="space-y-4">
                <Skeleton className="h-8 w-1/4" />
                <Skeleton className="h-4 w-full" />
                <Skeleton className="h-16 w-full" />
              </div>
            ) : (
              <div className="space-y-4">
                <div className="flex items-center gap-2">
                    <ScoreIcon className={`h-6 w-6 ${scorePercentage > 40 ? 'text-accent' : 'text-green-500'}`}/>
                    <h3 className="text-2xl font-bold">{scoreText}</h3>
                    <Badge variant={scorePercentage > 75 ? "destructive" : scorePercentage > 40 ? "default" : "secondary"}>
                        Score: {scorePercentage}
                    </Badge>
                </div>
                <Progress value={scorePercentage} indicatorClassName={progressColor} />
                 <div className="flex gap-2 pt-4">
                    <Button><Hand className="mr-2 h-4 w-4"/> Place Hold</Button>
                    <Button variant="secondary"><CheckCircle2 className="mr-2 h-4 w-4"/> Approve</Button>
                    <Button variant="ghost">Dismiss Alert</Button>
                </div>
                {isExplaining ? (
                  <Skeleton className="h-24 w-full mt-4" />
                ) : (
                  transaction.explanation && (
                    <p className="text-sm text-muted-foreground bg-secondary p-4 rounded-lg border mt-4">
                      {transaction.explanation}
                    </p>
                  )
                )}
              </div>
            )}
          </CardContent>
        </Card>
        <Card>
            <CardHeader>
                <CardTitle>Transaction Path</CardTitle>
            </CardHeader>
            <CardContent>
                <div className="flex items-center justify-between">
                    <div className="flex items-center gap-3">
                        <User className="h-8 w-8 text-muted-foreground"/>
                        <div>
                            <p className="font-semibold">{transaction.sender.name}</p>
                            <p className="text-sm text-muted-foreground">{transaction.sender.accountNumber}</p>
                        </div>
                    </div>
                    <div className="flex flex-col items-center">
                        <p className="font-bold text-lg text-primary">${transaction.amount.toFixed(2)}</p>
                        <ChevronRight className="h-8 w-8 text-muted-foreground"/>
                    </div>
                     <div className="flex items-center gap-3 text-right">
                        <div>
                            <p className="font-semibold">{transaction.recipient.name}</p>
                            <p className="text-sm text-muted-foreground">{transaction.recipient.accountNumber}</p>
                        </div>
                        <User className="h-8 w-8 text-muted-foreground"/>
                    </div>
                </div>
            </CardContent>
        </Card>
      </div>

      <div className="lg:col-span-1">
        <Card>
          <CardHeader>
            <CardTitle>Metadata</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4 text-sm">
            <div className="flex items-center justify-between">
              <span className="text-muted-foreground flex items-center gap-2"><Fingerprint /> Transaction ID</span>
              <span className="font-mono text-xs">{transaction.id}</span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-muted-foreground flex items-center gap-2"><Clock/> Timestamp</span>
              <span>{isClient ? format(parseISO(transaction.timestamp), "MMM d, yyyy 'at' h:mm a") : '...'}</span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-muted-foreground flex items-center gap-2"><AlertCircle /> Status</span>
              <Badge variant={transaction.status === 'FLAGGED' || transaction.status === 'ON_HOLD' ? 'destructive' : 'secondary'}>{transaction.status}</Badge>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-muted-foreground flex items-center gap-2"><Globe /> Location</span>
              <span>{transaction.location}</span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-muted-foreground flex items-center gap-2">IP Address</span>
              <span className="font-mono">{transaction.ipAddress}</span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-muted-foreground flex items-center gap-2">
                {getDeviceIcon()}
                Device
                </span>
              <span>{transaction.device}</span>
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
